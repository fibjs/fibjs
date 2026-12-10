/***************************************************************************
 *                                                                         *
 *   This file was automatically generated using idlc.js                   *
 *   PLEASE DO NOT EDIT!!!!                                                *
 *                                                                         *
 ***************************************************************************/

#pragma once

#include "semver.h"


namespace fibjs {
inline ClassInfo& semver_base::class_info()
{
    static ClassData::ClassMethod s_method[] = {
        { "parse", s_static_parse, true, ClassData::ASYNC_SYNC },
        { "valid", s_static_valid, true, ClassData::ASYNC_SYNC },
        { "clean", s_static_clean, true, ClassData::ASYNC_SYNC },
        { "compare", s_static_compare, true, ClassData::ASYNC_SYNC },
        { "compareLoose", s_static_compareLoose, true, ClassData::ASYNC_SYNC },
        { "compareBuild", s_static_compareBuild, true, ClassData::ASYNC_SYNC },
        { "rcompare", s_static_rcompare, true, ClassData::ASYNC_SYNC },
        { "sort", s_static_sort, true, ClassData::ASYNC_SYNC },
        { "rsort", s_static_rsort, true, ClassData::ASYNC_SYNC },
        { "gt", s_static_gt, true, ClassData::ASYNC_SYNC },
        { "gte", s_static_gte, true, ClassData::ASYNC_SYNC },
        { "lt", s_static_lt, true, ClassData::ASYNC_SYNC },
        { "lte", s_static_lte, true, ClassData::ASYNC_SYNC },
        { "eq", s_static_eq, true, ClassData::ASYNC_SYNC },
        { "neq", s_static_neq, true, ClassData::ASYNC_SYNC },
        { "cmp", s_static_cmp, true, ClassData::ASYNC_SYNC },
        { "validRange", s_static_validRange, true, ClassData::ASYNC_SYNC },
        { "satisfies", s_static_satisfies, true, ClassData::ASYNC_SYNC },
        { "maxSatisfying", s_static_maxSatisfying, true, ClassData::ASYNC_SYNC },
        { "minSatisfying", s_static_minSatisfying, true, ClassData::ASYNC_SYNC },
        { "minVersion", s_static_minVersion, true, ClassData::ASYNC_SYNC },
        { "gtr", s_static_gtr, true, ClassData::ASYNC_SYNC },
        { "ltr", s_static_ltr, true, ClassData::ASYNC_SYNC },
        { "outside", s_static_outside, true, ClassData::ASYNC_SYNC },
        { "intersects", s_static_intersects, true, ClassData::ASYNC_SYNC },
        { "prerelease", s_static_prerelease, true, ClassData::ASYNC_SYNC },
        { "major", s_static_major, true, ClassData::ASYNC_SYNC },
        { "minor", s_static_minor, true, ClassData::ASYNC_SYNC },
        { "patch", s_static_patch, true, ClassData::ASYNC_SYNC },
        { "inc", s_static_inc, true, ClassData::ASYNC_SYNC },
        { "diff", s_static_diff, true, ClassData::ASYNC_SYNC },
        { "coerce", s_static_coerce, true, ClassData::ASYNC_SYNC }
    };

    static ClassData::ClassProperty s_property[] = {
        { "SEMVER_SPEC_VERSION", s_static_get_SEMVER_SPEC_VERSION, block_set, true }
    };

    static ClassData s_cd = {
        "semver", true, s__new, NULL,
        ARRAYSIZE(s_method), s_method, 0, NULL, ARRAYSIZE(s_property), s_property, 0, NULL, NULL, NULL,
        &object_base::class_info(),
        false
    };

    static ClassInfo s_ci(s_cd);
    return s_ci;
}

inline void semver_base::s_static_get_SEMVER_SPEC_VERSION(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER(0, 0);

    hr = get_SEMVER_SPEC_VERSION(vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_parse(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<ParseType> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "version");

    ARG_NAMED(exlib::string, 0, "version");
    OPT_ARG_NAMED(Union_parse_options, 1, new SemVerOptions(), "options");

    hr = parse(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_valid(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "version");

    ARG_NAMED(exlib::string, 0, "version");
    OPT_ARG_NAMED(Union_valid_options, 1, new SemVerOptions(), "options");

    hr = valid(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_clean(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "version");

    ARG_NAMED(exlib::string, 0, "version");
    OPT_ARG_NAMED(Union_clean_options, 1, new SemVerOptions(), "options");

    hr = clean(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_compare(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "version2");
    OPT_ARG_NAMED(Union_compare_options, 2, new SemVerOptions(), "options");

    hr = compare(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_compareLoose(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "version2");

    hr = compareLoose(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_compareBuild(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "version2");
    OPT_ARG_NAMED(Union_compareBuild_options, 2, new SemVerOptions(), "options");

    hr = compareBuild(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_rcompare(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int32_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "version2");
    OPT_ARG_NAMED(Union_rcompare_options, 2, new SemVerOptions(), "options");

    hr = rcompare(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_sort(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "list");

    ARG_NAMED(std::vector<exlib::string>, 0, "list");
    OPT_ARG_NAMED(Union_sort_options, 1, new SemVerOptions(), "options");

    hr = sort(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_rsort(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<exlib::string> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "list");

    ARG_NAMED(std::vector<exlib::string>, 0, "list");
    OPT_ARG_NAMED(Union_rsort_options, 1, new SemVerOptions(), "options");

    hr = rsort(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_gt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "version2");
    OPT_ARG_NAMED(Union_gt_options, 2, new SemVerOptions(), "options");

    hr = gt(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_gte(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "version2");
    OPT_ARG_NAMED(Union_gte_options, 2, new SemVerOptions(), "options");

    hr = gte(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_lt(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "version2");
    OPT_ARG_NAMED(Union_lt_options, 2, new SemVerOptions(), "options");

    hr = lt(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_lte(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "version2");
    OPT_ARG_NAMED(Union_lte_options, 2, new SemVerOptions(), "options");

    hr = lte(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_eq(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "version2");
    OPT_ARG_NAMED(Union_eq_options, 2, new SemVerOptions(), "options");

    hr = eq(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_neq(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "version2");
    OPT_ARG_NAMED(Union_neq_options, 2, new SemVerOptions(), "options");

    hr = neq(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_cmp(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(4, 3, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "op");
    ARG_NAMED(exlib::string, 2, "version2");
    OPT_ARG_NAMED(Union_cmp_options, 3, new SemVerOptions(), "options");

    hr = cmp(v0, v1, v2, v3, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_validRange(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "range");

    ARG_NAMED(exlib::string, 0, "range");
    OPT_ARG_NAMED(Union_validRange_options, 1, new SemVerOptions(), "options");

    hr = validRange(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_satisfies(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "range");

    ARG_NAMED(exlib::string, 0, "version");
    ARG_NAMED(exlib::string, 1, "range");
    OPT_ARG_NAMED(Union_satisfies_options, 2, new SemVerOptions(), "options");

    hr = satisfies(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_maxSatisfying(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "range");

    ARG_NAMED(std::vector<exlib::string>, 0, "versions");
    ARG_NAMED(exlib::string, 1, "range");
    OPT_ARG_NAMED(Union_maxSatisfying_options, 2, new SemVerOptions(), "options");

    hr = maxSatisfying(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_minSatisfying(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "range");

    ARG_NAMED(std::vector<exlib::string>, 0, "versions");
    ARG_NAMED(exlib::string, 1, "range");
    OPT_ARG_NAMED(Union_minSatisfying_options, 2, new SemVerOptions(), "options");

    hr = minSatisfying(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_minVersion(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<MinVersionType> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "range");

    ARG_NAMED(exlib::string, 0, "range");
    OPT_ARG_NAMED(Union_minVersion_options, 1, new SemVerOptions(), "options");

    hr = minVersion(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_gtr(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "range");

    ARG_NAMED(exlib::string, 0, "version");
    ARG_NAMED(exlib::string, 1, "range");
    OPT_ARG_NAMED(Union_gtr_options, 2, new SemVerOptions(), "options");

    hr = gtr(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_ltr(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "range");

    ARG_NAMED(exlib::string, 0, "version");
    ARG_NAMED(exlib::string, 1, "range");
    OPT_ARG_NAMED(Union_ltr_options, 2, new SemVerOptions(), "options");

    hr = ltr(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_outside(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(4, 3, "hilo");

    ARG_NAMED(exlib::string, 0, "version");
    ARG_NAMED(exlib::string, 1, "range");
    ARG_NAMED(exlib::string, 2, "hilo");
    OPT_ARG_NAMED(Union_outside_options, 3, new SemVerOptions(), "options");

    hr = outside(v0, v1, v2, v3, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_intersects(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    bool vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(3, 2, "range2");

    ARG_NAMED(exlib::string, 0, "range1");
    ARG_NAMED(exlib::string, 1, "range2");
    OPT_ARG_NAMED(Union_intersects_options, 2, new SemVerOptions(), "options");

    hr = intersects(v0, v1, v2, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_prerelease(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    std::vector<std::variant<exlib::string, int64_t>> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "version");

    ARG_NAMED(exlib::string, 0, "version");
    OPT_ARG_NAMED(Union_prerelease_options, 1, new SemVerOptions(), "options");

    hr = prerelease(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_major(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "version");

    ARG_NAMED(exlib::string, 0, "version");
    OPT_ARG_NAMED(Union_major_options, 1, new SemVerOptions(), "options");

    hr = major(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_minor(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "version");

    ARG_NAMED(exlib::string, 0, "version");
    OPT_ARG_NAMED(Union_minor_options, 1, new SemVerOptions(), "options");

    hr = minor(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_patch(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    int64_t vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "version");

    ARG_NAMED(exlib::string, 0, "version");
    OPT_ARG_NAMED(Union_patch_options, 1, new SemVerOptions(), "options");

    hr = patch(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_inc(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(5, 2, "release");

    ARG_NAMED(exlib::string, 0, "version");
    ARG_NAMED(exlib::string, 1, "release");
    OPT_ARG_NAMED(Union_inc_options, 2, new SemVerOptions(), "options");
    OPT_ARG_NAMED(exlib::string, 3, "", "identifier");
    OPT_ARG_NAMED(Union_inc_identifierBase, 4, 0, "identifierBase");

    hr = inc(v0, v1, v2, v3, v4, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_diff(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    exlib::string vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 2, "version2");

    ARG_NAMED(exlib::string, 0, "version1");
    ARG_NAMED(exlib::string, 1, "version2");

    hr = diff(v0, v1, vr);

    METHOD_RETURN();
}

inline void semver_base::s_static_coerce(const v8::FunctionCallbackInfo<v8::Value>& args)
{
    obj_ptr<CoerceType> vr;

    METHOD_ENTER();

    METHOD_OVER_NAMED(2, 1, "version");

    ARG(Union_coerce_version, 0);
    OPT_ARG_NAMED(Union_coerce_options, 1, new SemVerOptions(), "options");

    hr = coerce(v0, v1, vr);

    METHOD_RETURN();
}

}
