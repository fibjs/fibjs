/*
 * jsc_loader.cpp
 *
 *  Created on: Jun 3, 2017
 *      Author: lion
 */

#include "object.h"
#include "path.h"
#include "SandBox.h"
#include "Buffer.h"
#include "ifs/zlib.h"
#include "loaders.h"
#include "version.h"
#include "v8/src/api/api-inl.h"
#include "v8/src/snapshot/code-serializer.h"
#include "v8/src/snapshot/snapshot-utils.h"
#include "v8/src/snapshot/snapshot.h"
#include "v8/src/base/vector.h"

namespace fibjs {

static inline int32_t jsc_read_i32(const uint8_t* p)
{
    int32_t v;
    memcpy(&v, p, sizeof(v));
    return v;
}

static inline void jsc_write_u32(uint8_t* p, uint32_t v)
{
    memcpy(p, &v, sizeof(v));
}

result_t jsc_Loader::compile(SandBox::Context* ctx, Buffer_base* src, exlib::string name,
    exlib::string arg_names, v8::Local<v8::Script>& script)
{
    result_t hr;

    obj_ptr<Buffer_base> unz;
    hr = zlib_base::cc_gunzip(src, -1, unz);
    if (hr.failed())
        return hr;

    Isolate* isolate = ctx->m_sb->holder();

    v8::Local<v8::String> soname = isolate->NewString(name);
    exlib::string pname;
    path_base::dirname(name, pname);

    Buffer* code = Buffer::Cast(unz);

    size_t total_len = code->length();
    if (total_len > (size_t)INT32_MAX || total_len < sizeof(int32_t) * 3)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: bad jsc file.");

    // The file is laid out as [v8 code cache][line table][line_count][src_len]
    // [version], and every field in front of the version is trusted as it is
    // read, so a truncated or corrupt file makes the reads below run past the
    // buffer and the subtractions go negative.  A negative code_len then
    // reaches V8 as a huge length (see the kHeaderSize check below), which
    // aborts the process inside base::Vector::length().  Validate each step.
    // Keep these subtractions in int32_t: `sizeof(int32_t)` promotes the
    // compound assignment to size_t, and clang 18 on mips64 then kept a
    // 33-bit intermediate for the later subtraction (producing a wild
    // line_table pointer).
    int32_t code_len = (int32_t)total_len - 4;

    if (code_len < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: bad jsc file.");

    if (jsc_read_i32(code->data() + code_len) != jsc_version)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: bad jsc version.");

    code_len -= 4;

    if (code_len < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: bad jsc file.");

    exlib::string s_temp_source;
    int32_t src_len = jsc_read_i32(code->data() + code_len);
    int32_t i;

    if (src_len < 0 || (size_t)src_len > (size_t)v8::String::kMaxLength
        || (uint64_t)src_len > (uint64_t)code->length() * 64 + 1024 * 1024)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: bad jsc file.");

    s_temp_source.resize(src_len);
    char* _temp_source = s_temp_source.data();

    for (i = 0; i < src_len; i++)
        _temp_source[i] = '.';

    code_len -= 4;

    if (code_len < 0)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: bad jsc file.");

    int32_t line_count = jsc_read_i32(code->data() + code_len);

    if (line_count < 0 || (int64_t)line_count * 4 > (int64_t)code_len)
        return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: bad jsc file.");

    code_len -= 4 * line_count;

    int64_t pos = 0;
    const uint8_t* line_table = code->data() + code_len;

    for (i = 0; i < line_count; i++) {
        int32_t delta = jsc_read_i32(line_table + (size_t)i * 4);
        if (delta < 0)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: bad jsc file.");
        pos += delta;
        if (pos >= src_len)
            break;
        _temp_source[(size_t)pos] = '\n';
        pos++;
    }

    {
        TryCatch try_catch;

        // Create placeholder source string
        v8::Local<v8::String> placeholder_source = isolate->NewString(s_temp_source);
        if (placeholder_source.IsEmpty())
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: bad jsc file.");
        
        // Calculate correct source hash using V8's internal API
        v8::internal::Isolate* i_isolate = reinterpret_cast<v8::internal::Isolate*>(isolate->m_isolate);
        v8::internal::DirectHandle<v8::internal::String> i_source = v8::Utils::OpenDirectHandle(*placeholder_source);
        
        // Use empty wrapped args (null) to match compilation time
        // The script was compiled without wrapped_arguments in util_compile.cpp
        v8::internal::DirectHandle<v8::internal::FixedArray> i_wrapped_args;  // empty/null handle
        
        v8::ScriptOriginOptions origin_options;
        uint32_t correct_hash = v8::internal::SerializedCodeData::SourceHash(
            i_source, i_wrapped_args, origin_options);
        
        // Make a writable copy of the cache data to fix the source hash and other checksums
        exlib::string cache_data_copy((const char*)code->data(), code_len);
        uint8_t* writable_cache = (uint8_t*)cache_data_copy.data();
        
        // SerializedCodeData header layout (all uint32_t):
        // Offset 0:  kMagicNumberOffset
        // Offset 4:  kVersionHashOffset
        // Offset 8:  kSourceHashOffset
        // Offset 12: kFlagHashOffset
        // Offset 16: kReadOnlySnapshotChecksumOffset
        // Offset 20: kPayloadLengthOffset
        // Offset 24: kChecksumOffset
        // Offset 28: kHeaderSize (pointer aligned)
        
        const uint32_t kSourceHashOffset = 8;
        const uint32_t kReadOnlySnapshotChecksumOffset = 16;
        const uint32_t kChecksumOffset = 24;
        const uint32_t kHeaderSize = 32;  // POINTER_SIZE_ALIGN(28) on 64-bit = 32

        // code_len - kHeaderSize is an unsigned subtraction: if the file left
        // less than a serialized-code header in front of the line table it
        // wraps around to a huge length, and Vector::length() (called by
        // Checksum) CHECK-fails and aborts the process.
        if (code_len < (int32_t)kHeaderSize)
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: bad jsc file.");

        // Update the source hash in the cache data
        jsc_write_u32(writable_cache + kSourceHashOffset, correct_hash);
        
        // Update the ReadOnly snapshot checksum to match current isolate's snapshot
        uint32_t expected_ro_checksum = v8::internal::Snapshot::ExtractReadOnlySnapshotChecksum(
            i_isolate->snapshot_blob());
        jsc_write_u32(writable_cache + kReadOnlySnapshotChecksumOffset, expected_ro_checksum);
        
        // Recalculate checksum over the payload (everything after header)
        // Only needed if v8_flags.verify_snapshot_checksum is true
        uint32_t new_checksum = v8::internal::Checksum(
            v8::base::Vector<const uint8_t>(writable_cache + kHeaderSize, code_len - kHeaderSize));
        jsc_write_u32(writable_cache + kChecksumOffset, new_checksum);
        
        v8::ScriptCompiler::CachedData* cache;
        cache = new v8::ScriptCompiler::CachedData(writable_cache, code_len);

        v8::Local<v8::PrimitiveArray> pargs = v8::PrimitiveArray::New(isolate->m_isolate, 1);
        pargs->Set(isolate->m_isolate, 0, v8::Number::New(isolate->m_isolate, ctx->m_sb->m_id));
        v8::ScriptOrigin so_origin(soname, -1, 0, false,
            -1, v8::Local<v8::Value>(), false, false, false, pargs);

        v8::ScriptCompiler::Source source(placeholder_source, so_origin, cache);

        script = v8::ScriptCompiler::Compile(isolate->context(), &source,
            v8::ScriptCompiler::kConsumeCodeCache)
                     .FromMaybe(v8::Local<v8::Script>());

        if (script.IsEmpty())
            return throwSyntaxError(try_catch);
        
        if (cache->rejected) {
            return result_t::make(CALL_E_INVALID_DATA).with_type_name(errtype::kError).with_code("ERR_INVALID_ARG_VALUE").with_message("SandBox: code cache was rejected.");
        }
    }

    return result_t();
}
}