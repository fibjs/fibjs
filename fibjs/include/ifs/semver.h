/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

/**
 @author Leo Hoo <lion@9465.net>
 */

#include "../object.h"

namespace fibjs {

class SemVerOptions;

class semver_base : public object_base {
    DECLARE_CLASS(semver_base);

public:
    using Union_parse_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_valid_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_clean_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_compare_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_compareBuild_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_rcompare_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_sort_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_rsort_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_gt_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_gte_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_lt_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_lte_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_eq_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_neq_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_cmp_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_validRange_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_satisfies_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_maxSatisfying_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_minSatisfying_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_minVersion_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_gtr_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_ltr_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_outside_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_intersects_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_prerelease_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_major_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_minor_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_patch_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_inc_options = std::variant<obj_ptr<SemVerOptions>, bool>;
    using Union_inc_identifierBase = std::variant<int32_t, bool>;
    using Union_coerce_version = std::variant<exlib::string, double>;
    using Union_coerce_options = std::variant<obj_ptr<SemVerOptions>, bool>;

public:
    class ParseType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("version"), GetReturnValue(isolate, version)).Check();
            retVal->Set(context, isolate->NewStringLiteral("raw"), GetReturnValue(isolate, raw)).Check();
            retVal->Set(context, isolate->NewStringLiteral("major"), GetReturnValue(isolate, major)).Check();
            retVal->Set(context, isolate->NewStringLiteral("minor"), GetReturnValue(isolate, minor)).Check();
            retVal->Set(context, isolate->NewStringLiteral("patch"), GetReturnValue(isolate, patch)).Check();
            retVal->Set(context, isolate->NewStringLiteral("prerelease"), GetReturnValue(isolate, prerelease)).Check();
            retVal->Set(context, isolate->NewStringLiteral("build"), GetReturnValue(isolate, build)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, version));
            args.push_back(GetReturnValue(isolate, raw));
            args.push_back(GetReturnValue(isolate, major));
            args.push_back(GetReturnValue(isolate, minor));
            args.push_back(GetReturnValue(isolate, patch));
            args.push_back(GetReturnValue(isolate, prerelease));
            args.push_back(GetReturnValue(isolate, build));
        }

    public:
        exlib::string version;
        exlib::string raw;
        int64_t major;
        int64_t minor;
        int64_t patch;
        std::vector<std::variant<exlib::string, int64_t>> prerelease;
        std::vector<exlib::string> build;
    };
    class MinVersionType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("version"), GetReturnValue(isolate, version)).Check();
            retVal->Set(context, isolate->NewStringLiteral("raw"), GetReturnValue(isolate, raw)).Check();
            retVal->Set(context, isolate->NewStringLiteral("major"), GetReturnValue(isolate, major)).Check();
            retVal->Set(context, isolate->NewStringLiteral("minor"), GetReturnValue(isolate, minor)).Check();
            retVal->Set(context, isolate->NewStringLiteral("patch"), GetReturnValue(isolate, patch)).Check();
            retVal->Set(context, isolate->NewStringLiteral("prerelease"), GetReturnValue(isolate, prerelease)).Check();
            retVal->Set(context, isolate->NewStringLiteral("build"), GetReturnValue(isolate, build)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, version));
            args.push_back(GetReturnValue(isolate, raw));
            args.push_back(GetReturnValue(isolate, major));
            args.push_back(GetReturnValue(isolate, minor));
            args.push_back(GetReturnValue(isolate, patch));
            args.push_back(GetReturnValue(isolate, prerelease));
            args.push_back(GetReturnValue(isolate, build));
        }

    public:
        exlib::string version;
        exlib::string raw;
        int64_t major;
        int64_t minor;
        int64_t patch;
        std::vector<std::variant<exlib::string, int64_t>> prerelease;
        std::vector<exlib::string> build;
    };
    class CoerceType : public NType {
    public:
        virtual bool spread_args() const override
        {
            return true;
        }

        virtual void to_value(Isolate* isolate, v8::Local<v8::Object>& retVal)
        {
            v8::Local<v8::Context> context = isolate->context();
            retVal->Set(context, isolate->NewStringLiteral("version"), GetReturnValue(isolate, version)).Check();
            retVal->Set(context, isolate->NewStringLiteral("raw"), GetReturnValue(isolate, raw)).Check();
            retVal->Set(context, isolate->NewStringLiteral("major"), GetReturnValue(isolate, major)).Check();
            retVal->Set(context, isolate->NewStringLiteral("minor"), GetReturnValue(isolate, minor)).Check();
            retVal->Set(context, isolate->NewStringLiteral("patch"), GetReturnValue(isolate, patch)).Check();
            retVal->Set(context, isolate->NewStringLiteral("prerelease"), GetReturnValue(isolate, prerelease)).Check();
            retVal->Set(context, isolate->NewStringLiteral("build"), GetReturnValue(isolate, build)).Check();
        }

        virtual void to_args(Isolate* isolate, std::vector<v8::Local<v8::Value>>& args)
        {
            args.push_back(GetReturnValue(isolate, version));
            args.push_back(GetReturnValue(isolate, raw));
            args.push_back(GetReturnValue(isolate, major));
            args.push_back(GetReturnValue(isolate, minor));
            args.push_back(GetReturnValue(isolate, patch));
            args.push_back(GetReturnValue(isolate, prerelease));
            args.push_back(GetReturnValue(isolate, build));
        }

    public:
        exlib::string version;
        exlib::string raw;
        int64_t major;
        int64_t minor;
        int64_t patch;
        std::vector<std::variant<exlib::string, int64_t>> prerelease;
        std::vector<exlib::string> build;
    };

public:
    // semver_base
    static result_t get_SEMVER_SPEC_VERSION(exlib::string& retVal);
    static result_t parse(exlib::string version, Union_parse_options options, obj_ptr<ParseType>& retVal);
    static result_t valid(exlib::string version, Union_valid_options options, exlib::string& retVal);
    static result_t clean(exlib::string version, Union_clean_options options, exlib::string& retVal);
    static result_t compare(exlib::string version1, exlib::string version2, Union_compare_options options, int32_t& retVal);
    static result_t compareLoose(exlib::string version1, exlib::string version2, int32_t& retVal);
    static result_t compareBuild(exlib::string version1, exlib::string version2, Union_compareBuild_options options, int32_t& retVal);
    static result_t rcompare(exlib::string version1, exlib::string version2, Union_rcompare_options options, int32_t& retVal);
    static result_t sort(std::vector<exlib::string>& list, Union_sort_options options, std::vector<exlib::string>& retVal);
    static result_t rsort(std::vector<exlib::string>& list, Union_rsort_options options, std::vector<exlib::string>& retVal);
    static result_t gt(exlib::string version1, exlib::string version2, Union_gt_options options, bool& retVal);
    static result_t gte(exlib::string version1, exlib::string version2, Union_gte_options options, bool& retVal);
    static result_t lt(exlib::string version1, exlib::string version2, Union_lt_options options, bool& retVal);
    static result_t lte(exlib::string version1, exlib::string version2, Union_lte_options options, bool& retVal);
    static result_t eq(exlib::string version1, exlib::string version2, Union_eq_options options, bool& retVal);
    static result_t neq(exlib::string version1, exlib::string version2, Union_neq_options options, bool& retVal);
    static result_t cmp(exlib::string version1, exlib::string op, exlib::string version2, Union_cmp_options options, bool& retVal);
    static result_t validRange(exlib::string range, Union_validRange_options options, exlib::string& retVal);
    static result_t satisfies(exlib::string version, exlib::string range, Union_satisfies_options options, bool& retVal);
    static result_t maxSatisfying(std::vector<exlib::string>& versions, exlib::string range, Union_maxSatisfying_options options, exlib::string& retVal);
    static result_t minSatisfying(std::vector<exlib::string>& versions, exlib::string range, Union_minSatisfying_options options, exlib::string& retVal);
    static result_t minVersion(exlib::string range, Union_minVersion_options options, obj_ptr<MinVersionType>& retVal);
    static result_t gtr(exlib::string version, exlib::string range, Union_gtr_options options, bool& retVal);
    static result_t ltr(exlib::string version, exlib::string range, Union_ltr_options options, bool& retVal);
    static result_t outside(exlib::string version, exlib::string range, exlib::string hilo, Union_outside_options options, bool& retVal);
    static result_t intersects(exlib::string range1, exlib::string range2, Union_intersects_options options, bool& retVal);
    static result_t prerelease(exlib::string version, Union_prerelease_options options, std::vector<std::variant<exlib::string, int64_t>>& retVal);
    static result_t major(exlib::string version, Union_major_options options, int64_t& retVal);
    static result_t minor(exlib::string version, Union_minor_options options, int64_t& retVal);
    static result_t patch(exlib::string version, Union_patch_options options, int64_t& retVal);
    static result_t inc(exlib::string version, exlib::string release, Union_inc_options options, exlib::string identifier, Union_inc_identifierBase identifierBase, exlib::string& retVal);
    static result_t diff(exlib::string version1, exlib::string version2, exlib::string& retVal);
    static result_t coerce(Union_coerce_version version, Union_coerce_options options, obj_ptr<CoerceType>& retVal);

public:
    static void s__new(const v8::FunctionCallbackInfo<v8::Value>& args)
    {
        CONSTRUCT_INIT();

        ThrowTypeError("not a constructor");
    }

    static result_t load(v8::Local<v8::Value> v, obj_ptr<semver_base>& retVal)
    { return result_t::type_mismatch(); }

public:
    static void s_static_get_SEMVER_SPEC_VERSION(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_valid(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_clean(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_compare(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_compareLoose(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_compareBuild(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_rcompare(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_sort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_rsort(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_gt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_gte(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_lt(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_lte(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_eq(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_neq(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_cmp(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_validRange(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_satisfies(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_maxSatisfying(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_minSatisfying(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_minVersion(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_gtr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_ltr(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_outside(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_intersects(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_prerelease(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_major(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_minor(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_patch(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_inc(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_diff(const v8::FunctionCallbackInfo<v8::Value>& args);
    static void s_static_coerce(const v8::FunctionCallbackInfo<v8::Value>& args);
};
}

#include "ifs/SemVerOptions.h"
#include "semver.inl.h"
