/*
 * opt_tools.cpp
 *
 * Runtime support for the embedded script table and the embedded
 * @fibjs/types corpus. Generated per-file data lives under
 * fibjs/src/embedded/ and only defines the static brotli payload plus the
 * descriptor.
 */

#include "options.h"
#include "Buffer.h"
#include "builtin_types.h"
#include "builtin_types_runtime.h"

#include <brotli/decode.h>
#include <vector>

namespace fibjs {

static bool brotli_decompress_to_string(const char* source, int32_t size, int32_t raw_size,
    exlib::string& out)
{
    if (!source || size < 0 || raw_size < 0)
        return false;

    std::vector<uint8_t> buf((size_t)(raw_size > 0 ? raw_size : 1));
    size_t decoded = (size_t)raw_size;
    BrotliDecoderResult result = BrotliDecoderDecompress(
        (size_t)size, (const uint8_t*)source, &decoded, buf.data());

    if (result != BROTLI_DECODER_RESULT_SUCCESS || decoded != (size_t)raw_size)
        return false;

    out.assign((const char*)buf.data(), (size_t)raw_size);
    return true;
}

bool OptData::getDate(obj_ptr<Buffer_base>& data) const
{
    exlib::string text;

    if (!brotli_decompress_to_string(source, size, raw_size, text))
        return false;

    data = new Buffer(text.data(), text.length());
    return true;
}

// ---------------------------------------------------------------------------
// embedded @fibjs/types corpus
// ---------------------------------------------------------------------------

static const BuiltinTypeFile* builtin_types_find(const char* name)
{
    if (!name)
        return nullptr;

    for (intptr_t i = 0; fibjs_builtin_types[i]; i++)
        if (!qstrcmp(fibjs_builtin_types[i]->name, name))
            return fibjs_builtin_types[i];

    return nullptr;
}

bool builtin_types_read(const char* name, exlib::string& out)
{
    const BuiltinTypeFile* file = builtin_types_find(name);
    if (!file || file->compressed_size < 0 || file->raw_size < 0)
        return false;

    return brotli_decompress_to_string((const char*)file->data,
        file->compressed_size, file->raw_size, out);
}

bool builtin_types_has(const char* name)
{
    return builtin_types_find(name) != nullptr;
}

bool builtin_types_size(const char* name, int32_t& size)
{
    const BuiltinTypeFile* file = builtin_types_find(name);
    if (!file || file->raw_size < 0)
        return false;

    size = file->raw_size;
    return true;
}

}
