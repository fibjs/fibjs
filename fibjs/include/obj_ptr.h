/*
 * obj_ptr.h
 *
 *  Created on: Jul 27, 2012
 *      Author: lion
 */

#pragma once

#include <exlib/include/utils.h>
#include <atomic>
#include <mutex>
#include <type_traits>

namespace fibjs {

class obj_base {
public:
    class weak_stub {
    public:
        weak_stub(obj_base* obj)
            : refs_(1)
            , this_(obj)
        {
        }

        void Ref()
        {
            refs_.inc();
        }

        void Unref()
        {
            if (refs_.dec() == 0)
                delete this;
        }

        void clean()
        {
            this_ = (obj_base*)NULL;
            Unref();
        }

        obj_base* obj()
        {
            return this_;
        }

    private:
        exlib::atomic refs_;
        exlib::atomic_ptr<obj_base> this_;
    };

public:
    virtual ~obj_base()
    {
        weak_stub* p = weak_;

        if (p)
            p->clean();
    }

public:
    virtual void Ref()
    {
        internalRef();
    }

    virtual void Unref()
    {
        if (internalUnref() == 0)
            delete this;
    }

    weak_stub* get_stub()
    {
        weak_stub* p = weak_;

        if (p)
            return p;

        weak_stub* pNew = new weak_stub(this);
        if (weak_.CompareAndSwap((weak_stub*)NULL, pNew))
            delete pNew;

        return weak_;
    }

    // Current strong reference count.  Used by the XML tree teardown to tell
    // exclusively owned children (which die together with their parent) from
    // shared ones (JS wrapper / query result still holds them).
    intptr_t refCount()
    {
        return refs();
    }

protected:
    intptr_t internalRef()
    {
        return refs_.inc();
    }

    intptr_t internalUnref()
    {
        return refs_.dec();
    }

    intptr_t refs()
    {
        return refs_;
    }

private:
    exlib::atomic refs_;
    exlib::atomic_ptr<weak_stub> weak_;
};

template <class T>
class obj_ptr {
public:
    obj_ptr()
    {
    }

    obj_ptr(T* lp)
        : p(_ref_ptr(lp))
    {
    }

    obj_ptr(const obj_ptr<T>& lp)
        : p(_ref_ptr((T*)lp))
    {
    }

    template <class Q>
    obj_ptr(const obj_ptr<Q>& lp)
        : p(_ref_ptr((Q*)lp))
    {
    }

    ~obj_ptr()
    {
        if (p)
            p->Unref();
    }

    T* operator=(T* lp)
    {
        if (lp == p)
            return lp;

        return _attach(_ref_ptr(lp));
    }

    T* operator=(const obj_ptr<T>& lp)
    {
        return operator=((T*)lp);
    }

    template <class Q>
    T* operator=(const obj_ptr<Q>& lp)
    {
        static_assert(std::is_base_of<T, Q>::value, "Q must be derived from T");
        return operator=((Q*)lp);
    }

    template <class Q>
    Q* As() const
    {
        static_assert(std::is_base_of<T, Q>::value, "Q must be derived from T");
        return (Q*)p;
    }

    T* get() const
    {
        return p;
    }

    operator T*() const
    {
        return p;
    }

    T& operator*() const
    {
        return *p;
    }

    bool operator!() const
    {
        return (p == NULL);
    }

    bool operator==(T* pT) const
    {
        return p == pT;
    }

    bool operator==(const obj_ptr<T>& lp) const
    {
        return p == (T*)lp;
    }

    T* operator->() const
    {
        return p;
    }

    void Release()
    {
        _attach((T*)NULL);
    }

private:
    T* _ref_ptr(T* lp)
    {
        if (lp != NULL)
            lp->Ref();

        return lp;
    }

    T* _attach(T* p2)
    {
        T* p1 = p;
        p = p2;
        if (p1)
            p1->Unref();

        return p2;
    }

private:
    // obj_ptr is a single-thread ownership handle. The pointer field is a
    // plain memory read/write; use shared_ptr<T> for a pointer shared across
    // threads.
    T* p = nullptr;
};

// Thread-safe intrusive shared pointer for fields accessed from more than one
// thread. The spinlock protects the pointer identity and the paired Ref/Unref
// transition. load() returns an obj_ptr snapshot that keeps the object alive
// after the lock is dropped; assignment swaps under the lock and releases the
// old reference outside the lock.
template <class T>
class shared_ptr {
public:
    shared_ptr() = default;

    shared_ptr(T* lp)
    {
        if (lp) {
            lp->Ref();
            m_p = lp;
        }
    }

    shared_ptr(const obj_ptr<T>& lp)
    {
        T* raw = (T*)lp;
        if (raw) {
            raw->Ref();
            m_p = raw;
        }
    }

    shared_ptr(const shared_ptr<T>& lp)
    {
        std::lock_guard<exlib::spinlock> lock(lp.m_lock);
        m_p = lp.m_p;
        if (m_p)
            m_p->Ref();
    }

    shared_ptr(shared_ptr<T>&& lp)
    {
        std::lock_guard<exlib::spinlock> lock(lp.m_lock);
        m_p = lp.m_p;
        lp.m_p = nullptr;
    }

    ~shared_ptr()
    {
        if (m_p)
            m_p->Unref();
    }

    shared_ptr& operator=(T* lp)
    {
        if (lp)
            lp->Ref();
        swap_store(lp);
        return *this;
    }

    shared_ptr& operator=(const obj_ptr<T>& lp)
    {
        return operator=((T*)lp);
    }

    shared_ptr& operator=(const shared_ptr<T>& lp)
    {
        if (this == &lp)
            return *this;

        T* np;
        {
            std::lock_guard<exlib::spinlock> lock(lp.m_lock);
            np = lp.m_p;
            if (np)
                np->Ref();
        }
        swap_store(np);
        return *this;
    }

    shared_ptr& operator=(shared_ptr<T>&& lp)
    {
        if (this == &lp)
            return *this;

        T* np;
        {
            std::lock_guard<exlib::spinlock> lock(lp.m_lock);
            np = lp.m_p;
            lp.m_p = nullptr;
        }
        swap_store(np);
        return *this;
    }

    obj_ptr<T> load() const
    {
        std::lock_guard<exlib::spinlock> lock(m_lock);
        return obj_ptr<T>(m_p);
    }

private:
    void swap_store(T* np)
    {
        T* old;
        {
            std::lock_guard<exlib::spinlock> lock(m_lock);
            old = m_p;
            m_p = np;
        }
        if (old)
            old->Unref();
    }

private:
    mutable exlib::spinlock m_lock;
    T* m_p = nullptr;
};

template <class T>
class weak_ptr {
public:
    weak_ptr()
    {
    }

    weak_ptr(T* lp)
    {
        _assign(lp);
    }

    weak_ptr(const weak_ptr<T>& lp)
    {
        _assign(lp);
    }

    ~weak_ptr()
    {
        Release();
    }

    T* operator=(T* lp)
    {
        return _assign(lp);
    }

    template <class Q>
    T* operator=(Q* lp)
    {
        return _assign(lp);
    }

    T* operator=(const weak_ptr<T>& lp)
    {
        return _assign(lp);
    }

    template <class Q>
    T* operator=(const weak_ptr<Q>& lp)
    {
        return _assign(lp);
    }

    operator T*() const
    {
        return p ? (T*)p.value()->obj() : (T*)NULL;
    }

    T& operator*() const
    {
        return *p;
    }

    bool operator!() const
    {
        return (p == NULL) || (p.value()->obj() == NULL);
    }

    bool operator==(T* pT) const
    {
        if (p == NULL)
            return pT == NULL;

        if (pT == NULL)
            return false;

        return (T*)p.value()->obj() == pT;
    }

    T* operator->()
    {
        return p ? (T*)p.value()->obj() : (T*)NULL;
    }

    void Release()
    {
        obj_base::weak_stub* p1 = p.xchg((obj_base::weak_stub*)NULL);
        if (p1)
            p1->Unref();
    }

private:
    T* _assign(T* p2)
    {
        obj_base::weak_stub* p2_ = p2 ? p2->get_stub() : (obj_base::weak_stub*)NULL;
        if (p2_)
            p2_->Ref();

        obj_base::weak_stub* p1 = p.xchg(p2_);
        if (p1)
            p1->Unref();

        return p2;
    }

private:
    exlib::atomic_ptr<obj_base::weak_stub> p;
};
}
