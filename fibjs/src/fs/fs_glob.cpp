/*
 * fs_glob.cpp
 *
 *  Created on: Sep 19, 2012
 *      Author: lion
 */

#ifndef _WIN32
#define _FILE_OFFSET_BITS 64
#endif

#include "ifs/fs.h"
#include "path.h"
#include "AsyncUV.h"
#include "utils.h"
#include "Stat.h"
#include "DirEntry.h"
#include <set>
#include <algorithm>
#include <vector>
#include <memory>
#include <unordered_map>
#include "match/path_match.h"

namespace fibjs {

#ifdef _WIN32
const bool isWindows = true;
#else
const bool isWindows = false;
#endif

// Helper function to check if pattern ends with path separator
static bool endsWithPathSeparator(const exlib::string& pattern)
{
    if (pattern.empty()) {
        return false;
    }
    return isPathSeparator(pattern[pattern.length() - 1]);
}

// Helper function to get pattern without trailing path separator
static exlib::string removeTrailingPathSeparator(const exlib::string& pattern)
{
    if (pattern.empty() || !endsWithPathSeparator(pattern)) {
        return pattern;
    }
    return pattern.substr(0, pattern.length() - 1);
}

// Structure to hold path and dirent information
struct GlobResult {
    exlib::string path;
    obj_ptr<DirEntry> dirent;

    GlobResult(const exlib::string& p)
        : path(p)
    {
    }
    GlobResult(const exlib::string& p, obj_ptr<DirEntry> d)
        : path(p)
        , dirent(d)
    {
    }

    bool operator<(const GlobResult& other) const
    {
        return path < other.path;
    }
};

// Helper function to check if a path should be ignored
static bool shouldIgnore(const exlib::string& path, const std::vector<std::shared_ptr<MinimatchPattern>>& excludePatterns)
{
    for (const auto& pattern : excludePatterns) {
        if (pattern->match(path)) {
            return true;
        }
    }
    return false;
}

// Helper function to check if a pattern starts with ./
// Use path module's functionality for better relative path detection
static bool isRelativePattern(const exlib::string& pattern)
{
    if (pattern.length() < 2) {
        return false;
    }

    // Use path module to normalize and check if pattern starts with current directory reference
    if (pattern.substr(0, 2) == "./"
#ifdef _WIN32
        || pattern.substr(0, 2) == ".\\"
#endif
    ) {
        return true;
    }

    // Also check using path module's resolve functionality to detect relative patterns
    exlib::string normalized;
    result_t hr = path_base::normalize(pattern, normalized);
    if (hr.ok()) {
        // If normalized path is different and doesn't start with /, it might be relative
        bool isAbs = false;
        result_t absCheck = path_base::isAbsolute(normalized, isAbs);
        if (absCheck.ok() && !isAbs && normalized.length() >= 2) {
            return normalized.substr(0, 2) == "./"
#ifdef _WIN32
                || normalized.substr(0, 2) == ".\\"
#endif
                ;
        }
    }

    return false;
}

// Helper function to check if a pattern is absolute
// Use path module's isAbsolute function for better detection
static bool isAbsolutePattern(const exlib::string& pattern)
{
    if (pattern.length() == 0)
        return false;

    bool retVal;
    result_t hr = path_base::isAbsolute(pattern, retVal);
    return (hr.ok()) ? retVal : false;
}

#ifdef _WIN32
// Helper function to check if a pattern is UNC path (Windows only)
static bool isUNCPath(const exlib::string& pattern)
{
    return pattern.length() >= 2 && pattern[0] == '\\' && pattern[1] == '\\';
}

// Helper function to check if a pattern has a drive letter (Windows only)
static bool hasDriveLetter(const exlib::string& pattern)
{
    return pattern.length() >= 3 && qisascii(pattern[0]) && pattern[1] == ':' && isPathSlash(pattern[2]);
}
#endif

// Helper function to normalize pattern
// Use path module's normalize function for better pattern handling
static exlib::string normalizePattern(const exlib::string& pattern)
{
    if (isRelativePattern(pattern)) {
        // Remove "./" or ".\" prefix for relative patterns
        if (pattern.length() >= 2 && (pattern.substr(0, 2) == "./"
#ifdef _WIN32
                || pattern.substr(0, 2) == ".\\"
#endif
                )) {
            exlib::string withoutPrefix = pattern.substr(2);
            // Use path module to normalize the remaining pattern
            exlib::string normalized;
            result_t hr = path_base::normalize(withoutPrefix, normalized);
            return (hr.ok()) ? normalized : withoutPrefix;
        }
    }

    // For non-relative patterns, still normalize them using path module
    exlib::string normalized;
    result_t hr = path_base::normalize(pattern, normalized);
    return (hr.ok()) ? normalized : pattern;
}

// Helper function to split pattern into components
// Use path module's normalize to handle complex path structures
static std::vector<exlib::string> splitPattern(const exlib::string& pattern)
{
    std::vector<exlib::string> components;
    if (pattern.empty()) {
        return components;
    }

    // First normalize the pattern to handle various path formats consistently
    exlib::string normalized;
    result_t hr = path_base::normalize(pattern, normalized);
    const exlib::string& workingPattern = (hr.ok()) ? normalized : pattern;

    size_t start = 0;
    size_t pos = 0;

#ifdef _WIN32
    // Special handling for UNC paths - skip the initial "\\" and treat it as a single entity
    if (isUNCPath(workingPattern)) {
        start = 2; // Skip the UNC prefix \\
        pos = 2;
    }
#endif

    // Use path module's path separator detection for better cross-platform compatibility
    while (pos < workingPattern.length()) {
        char c = workingPattern[pos];

        if (isPathSlash(c)) {
            if (pos > start) {
                components.push_back(workingPattern.substr(start, pos - start));
            }
            start = pos + 1;
        }
        pos++;
    }

    // Add the last component
    if (start < workingPattern.length()) {
        components.push_back(workingPattern.substr(start));
    } else if (start == workingPattern.length() && workingPattern.length() > 0) {
        // Pattern ends with separator, add empty component to preserve trailing separator meaning
        char lastChar = workingPattern[workingPattern.length() - 1];
        if (isPathSlash(lastChar)) {
            components.push_back("");
        }
    }

    return components;
}

// Helper function to find the first wildcard component index
static int findFirstWildcardComponent(const std::vector<exlib::string>& components)
{
    for (size_t i = 0; i < components.size(); ++i) {
        const exlib::string& component = components[i];

        // Use the unified wildcard checking function from path_match
        if (containsWildcards(component.c_str())) {
            return static_cast<int>(i);
        }
    }
    return -1;
}

// Helper function to create DirEntry object for a file
static obj_ptr<DirEntry> createDirEntry(const exlib::string& name, const exlib::string& parentPath, uint32_t mode)
{
    obj_ptr<DirEntry> dirent = new DirEntry();
    dirent->fill(name, parentPath, mode);
    return dirent;
}

// Split the first path component off a pattern, e.g. "a/b*.js" -> "a", "b*.js".
static void splitFirstPatternComponent(const exlib::string& remaining, exlib::string& first, exlib::string& rest)
{
    for (size_t i = 0; i < remaining.length(); i++) {
        if (isPathSlash(remaining[i])) {
            first = remaining.substr(0, i);
            rest = remaining.substr(i + 1);
            return;
        }
    }

    first = remaining;
    rest.clear();
}

// Compiled form of one glob invocation: the full pattern, its variants and
// the exclude patterns are tokenized once instead of once per candidate path.
// The same walk used to construct and tokenize the main pattern, every exclude
// pattern and every recursion-pruning component for each directory entry.
struct GlobMatchContext {
    std::shared_ptr<MinimatchPattern> pattern;
    // Non-null for a pattern that ends with a separator: only directories can
    // match, and the trailing separator is not part of the pattern.
    std::shared_ptr<MinimatchPattern> dir_pattern;
    // Non-null for "prefix/**": every directory on the way can be a result.
    std::shared_ptr<MinimatchPattern> prefix;
    exlib::string prefix_text;
    const std::vector<std::shared_ptr<MinimatchPattern>>* excludes = NULL;
    // Component patterns used by canRecurseInto(); each distinct component is
    // tokenized once for the whole walk.
    std::unordered_map<exlib::string, std::shared_ptr<MinimatchPattern>> components;

    const MinimatchPattern& component(const exlib::string& name)
    {
        auto it = components.find(name);
        if (it != components.end())
            return *it->second;

        std::shared_ptr<MinimatchPattern> matcher = std::make_shared<MinimatchPattern>(name, isWindows);
        const MinimatchPattern& ret = *matcher;
        components.emplace(name, std::move(matcher));
        return ret;
    }
};

static GlobMatchContext make_match_context(const exlib::string& pattern,
    const std::vector<std::shared_ptr<MinimatchPattern>>& excludes)
{
    GlobMatchContext ctx;
    ctx.pattern = std::make_shared<MinimatchPattern>(pattern, isWindows);
    ctx.excludes = &excludes;

    if (endsWithPathSeparator(pattern)) {
        exlib::string dir_pattern = removeTrailingPathSeparator(pattern);
        ctx.dir_pattern = std::make_shared<MinimatchPattern>(dir_pattern, isWindows);
    }

    if (pattern.length() > 2 && pattern.substr(pattern.length() - 2) == "**"
        && isPathSeparator(pattern[pattern.length() - 3])) {
        ctx.prefix_text = pattern.substr(0, pattern.length() - 3);
        ctx.prefix = std::make_shared<MinimatchPattern>(ctx.prefix_text, isWindows);
    }

    return ctx;
}

// Whether a match can still exist under a directory named entryName.
// The first unconsumed pattern component must match the directory name,
// or be ** (which matches any number of path segments).
static bool canRecurseInto(const exlib::string& entryName, const exlib::string& remaining,
    GlobMatchContext& ctx)
{
    if (remaining.empty())
        return false;

    exlib::string first, rest;

    splitFirstPatternComponent(remaining, first, rest);

    if (first == "**")
        return true;

    return ctx.component(first).match(entryName);
}

// Simplified recursive function to walk directory tree and collect matching files
//
// `remaining` holds the pattern components that are still unconsumed for
// pruning: a match below a directory requires the first remaining component
// to match the directory name (or be **), so the walk only descends when
// that holds. Otherwise a pattern like "test/test.js" would recursively
// scan the whole tree instead of just the "test" directory.
static void walkDirectorySimple(
    const exlib::string& basePath,
    const exlib::string& currentPath,
    GlobMatchContext& ctx,
    const exlib::string& remaining,
    std::set<GlobResult>& results,
    bool withFileTypes = false,
    int depth = 0,
    int maxDepth = 100)
{
    if (depth > maxDepth)
        return;

    // Special handling for patterns ending with "**"
    // When pattern ends with **, include directories that match the prefix
    if (ctx.prefix) {
        const exlib::string& prefix = ctx.prefix_text;

        // If current path matches prefix, include it in results
        if (currentPath == prefix || ctx.prefix->match(currentPath)) {

            if (!shouldIgnore(currentPath.empty() ? "." : currentPath, *ctx.excludes)) {
                exlib::string resultPath = currentPath.empty() ? "." : currentPath;
                if (withFileTypes) {
                    exlib::string name;
                    exlib::string parent;
                    if (!currentPath.empty()) {
                        path_base::basename(currentPath, "", name);
                        path_base::dirname(currentPath, parent);
                        if (parent.empty())
                            parent = basePath;
                        else
                            os_join(basePath, parent, parent);
                    } else {
                        path_base::basename(basePath, "", name);
                        path_base::dirname(basePath, parent);
                    }
                    // For ** patterns, we know these are directories
                    obj_ptr<DirEntry> dirent = createDirEntry(name, parent, UV_DIRENT_DIR);
                    if (dirent) {
                        results.insert(GlobResult(resultPath, dirent));
                    } else {
                        results.insert(GlobResult(resultPath));
                    }
                } else {
                    results.insert(GlobResult(resultPath));
                }
            }
        }
    }

    exlib::string fullPath;
    if (!currentPath.empty()) {
        // Use path module's os_join for proper cross-platform path construction
        os_join(basePath, currentPath, fullPath);
    } else {
        fullPath = basePath;
    }

    AutoReq req;
    int32_t ret = uv_fs_scandir(NULL, &req, fullPath.c_str(), 0, NULL);
    if (ret < 0)
        return; // Directory doesn't exist or can't be read

    uv_dirent_t dirent;
    while (uv_fs_scandir_next(&req, &dirent) != UV_EOF) {
        exlib::string entryName = dirent.name;
        exlib::string relativePath;

        if (currentPath.empty()) {
            relativePath = entryName;
        } else {
            // os_join already normalizes the result, so the extra
            // path_base::normalize() pass this code used to run per directory
            // entry was pure overhead.
            os_join(currentPath, entryName, relativePath);
        }

        // Skip if ignored
        if (shouldIgnore(relativePath, *ctx.excludes)) {
            continue;
        }

        // Check if this path matches the pattern
        bool isMatch = false;

        // Special handling for patterns ending with path separator - only match directories
        if (ctx.dir_pattern) {
            if (dirent.type == UV_DIRENT_DIR) {
                isMatch = ctx.dir_pattern->match(relativePath);
            }
        } else {
            // Normal pattern matching
            isMatch = ctx.pattern->match(relativePath);
        }

        if (isMatch) {
            if (withFileTypes) {
                exlib::string entryFullPath;
                if (!currentPath.empty()) {
                    // Use path module's os_join for proper cross-platform path construction
                    os_join(basePath, currentPath, entryFullPath);
                } else {
                    entryFullPath = basePath;
                }

                obj_ptr<DirEntry> direntObj = createDirEntry(entryName, entryFullPath, dirent_type_to_mode(dirent.type));
                if (direntObj) {
                    results.insert(GlobResult(relativePath, direntObj));
                } else {
                    results.insert(GlobResult(relativePath));
                }
            } else {
                results.insert(GlobResult(relativePath));
            }
        }

        // If it's a directory, continue walking when the pattern can still
        // match something below it.
        if (dirent.type == UV_DIRENT_DIR && canRecurseInto(entryName, remaining, ctx)) {
            exlib::string nextRemaining = remaining;
            exlib::string first, rest;

            splitFirstPatternComponent(remaining, first, rest);
            if (first != "**")
                nextRemaining = rest;

            walkDirectorySimple(basePath, relativePath, ctx, nextRemaining, results, withFileTypes, depth + 1, maxDepth);
        }
    }
}

using GlobOptions = Options_fs_glob_opts;

result_t fs_base::glob(std::vector<exlib::string>& patterns, GlobOptions* opts, Union_glob_ret& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    // The async call re-invokes this function with the same converted argument
    // slots, so `opts` is still the object built by the glue.
    GlobOptions* _opts = opts;

    // Get working directory from options or use current directory
    exlib::string cwd;
    if (_opts->cwd.has_value()) {
        cwd = _opts->cwd.value();
    } else {
        process_base::cwd(cwd);
    }
    os_normalize(cwd, cwd, true);

    std::set<GlobResult> results;

    // Tokenize the exclude patterns once for the whole call: they are tested
    // against every directory entry of every pattern below.
    std::vector<std::shared_ptr<MinimatchPattern>> excludeMatchers;
    if (_opts->exclude.has_value()) {
        const std::vector<exlib::string>& excludePatterns = _opts->exclude.value();
        excludeMatchers.reserve(excludePatterns.size());
        for (const auto& exclude : excludePatterns)
            excludeMatchers.push_back(std::make_shared<MinimatchPattern>(exclude, isWindows));
    }

    // Check if withFileTypes is enabled
    bool withFileTypes = false;
    if (_opts->withFileTypes.has_value()) {
        withFileTypes = _opts->withFileTypes.value();
    }

    for (const auto& pattern : patterns) {
        if (pattern.empty()) {
            continue;
        }

        exlib::string normalizedPattern = normalizePattern(pattern);

        // Handle absolute patterns
        if (isAbsolutePattern(pattern)) {
            // Split the absolute pattern into components
            std::vector<exlib::string> components = splitPattern(normalizedPattern);
            if (components.empty()) {
                continue;
            }

            // Find the first component with wildcards
            int wildcardIndex = findFirstWildcardComponent(components);

            if (wildcardIndex == -1) {
                // No wildcards, check if file exists directly
                AutoReq req;
                int32_t ret = uv_fs_stat(NULL, &req, normalizedPattern.c_str(), NULL);
                if (ret >= 0) {
                    if (withFileTypes) {
                        exlib::string name, parent;
                        path_base::basename(normalizedPattern, "", name);
                        path_base::dirname(normalizedPattern, parent);

                        // Use st_mode directly
                        uint32_t mode = req.statbuf.st_mode;

                        obj_ptr<DirEntry> dirent = createDirEntry(name, parent, mode);
                        if (dirent) {
                            results.insert(GlobResult(normalizedPattern, dirent));
                        } else {
                            results.insert(GlobResult(normalizedPattern));
                        }
                    } else {
                        results.insert(GlobResult(normalizedPattern));
                    }
                }
            } else {
                // Has wildcards, extract base path and relative pattern
                exlib::string basePath;
                if (wildcardIndex == 0) {
#ifdef _WIN32
                    // First component has wildcard, we need to handle drive letter
                    // Extract drive letter from normalized pattern if present
                    if (hasDriveLetter(normalizedPattern)) {
                        basePath = normalizedPattern.substr(0, 3); // e.g., "C:\"
                    } else if (isUNCPath(normalizedPattern)) {
                        // UNC path - find the first component (\\server\share)
                        size_t pos = 2;
                        int backslashCount = 0;
                        while (pos < normalizedPattern.length() && backslashCount < 2) {
                            if (isPathSlash(normalizedPattern[pos])) {
                                backslashCount++;
                            }
                            pos++;
                        }
                        basePath = normalizedPattern.substr(0, pos - 1);
                    } else {
                        basePath = "\\"; // Fallback
                    }
#else
                    // First component has wildcard, use root as base
                    basePath = "/";
#endif
                } else {
                    // Build base path from components before wildcard
                    // Use path module's vector-based join for proper cross-platform path construction
                    std::vector<exlib::string> baseComponents;

#ifdef _WIN32
                    // Handle Windows drive letter
                    if (hasDriveLetter(normalizedPattern)) {
                        // For patterns like "D:\path\*.js", components are ["D:", "path", "*.js"]
                        // Build vector with drive letter and path components
                        baseComponents.push_back(components[0] + "\\");
                        for (int i = 1; i < wildcardIndex; ++i) {
                            baseComponents.push_back(components[i]);
                        }

                        // Use os_join for cross-platform path construction
                        result_t hr = os_join(baseComponents, basePath);
                        if (hr.failed()) {
                            basePath = "";
                        }
                    } else if (isUNCPath(normalizedPattern)) {
                        // UNC path - manually construct to preserve \\ prefix
                        // Cannot use os_join because it may normalize away the UNC prefix
                        basePath = "\\\\";
                        for (int i = 0; i < wildcardIndex; ++i) {
                            if (i > 0) {
                                basePath += "\\";
                            }
                            basePath += components[i];
                        }
                    } else {
                        // Regular absolute path
                        baseComponents.push_back("\\");
                        for (int i = 0; i < wildcardIndex; ++i) {
                            baseComponents.push_back(components[i]);
                        }

                        // Use os_join for cross-platform path construction
                        result_t hr = os_join(baseComponents, basePath);
                        if (hr.failed()) {
                            basePath = "";
                        }
                    }
#else
                    // POSIX path - start with root
                    baseComponents.push_back("/");
                    for (int i = 0; i < wildcardIndex; ++i) {
                        baseComponents.push_back(components[i]);
                    }

                    // Use os_join for cross-platform path construction
                    result_t hr = os_join(baseComponents, basePath);
                    if (hr.failed()) {
                        // This should not happen with os_join, but keep as safety fallback
                        basePath = ""; // Handle error case
                    }
#endif
                }

                // Build relative pattern from wildcard component onwards
                std::vector<exlib::string> relativeComponents(components.begin() + wildcardIndex, components.end());
                exlib::string relativePattern;
                os_join(relativeComponents, relativePattern);

                // Preserve trailing path separator from original pattern if it exists
                if (endsWithPathSeparator(normalizedPattern)) {
                    relativePattern += "/";
                }

                // Use temporary results set for this pattern
                std::set<GlobResult> tempResults;
                GlobMatchContext ctx = make_match_context(relativePattern, excludeMatchers);
                walkDirectorySimple(basePath, "", ctx, relativePattern, tempResults, withFileTypes);

                // Convert relative results to absolute using os_join
                for (const auto& result : tempResults) {
                    exlib::string absolutePath;

                    // Use os_join for cross-platform absolute path construction
                    result_t hr = os_join(basePath, result.path, absolutePath);

                    // Fallback to manual construction if path module fails
                    if (hr.failed()) {
                        // This should rarely happen with os_join
                        absolutePath = basePath + result.path; // Simple fallback
                    }

                    if (result.dirent) {
                        results.insert(GlobResult(absolutePath, result.dirent));
                    } else {
                        results.insert(GlobResult(absolutePath));
                    }
                }
            }
            continue;
        }

        // Handle relative patterns
        GlobMatchContext ctx = make_match_context(normalizedPattern, excludeMatchers);
        walkDirectorySimple(cwd, "", ctx, normalizedPattern, results, withFileTypes);
    }

    // Convert set to sorted array
    std::vector<exlib::string> paths;
    std::vector<obj_ptr<DirEntry_base>> entries;

    for (const auto& result : results) {
        if (withFileTypes && result.dirent)
            entries.push_back(result.dirent);
        else
            paths.push_back(result.path);
    }

    if (withFileTypes)
        retVal = std::move(entries);
    else
        retVal = std::move(paths);

    return result_t();
}

result_t fs_base::glob(exlib::string pattern, GlobOptions* opts, Union_glob_ret& retVal, AsyncHandle ac)
{
    std::vector<exlib::string> patterns;
    patterns.push_back(pattern);

    return glob(patterns, opts, retVal, std::move(ac));
}

result_t fs_base::glob(std::vector<exlib::string>& patterns, std::vector<exlib::string>& retVal, AsyncHandle ac)
{
    if (ac.isSync())
        return result_t::nosync();

    Union_glob_ret result;
    result_t hr = glob(patterns, new GlobOptions(), result, std::move(ac));
    if (hr.failed())
        return hr;

    retVal = std::move(std::get<std::vector<exlib::string>>(result));
    return result_t();
}

result_t fs_base::glob(exlib::string pattern, std::vector<exlib::string>& retVal, AsyncHandle ac)
{
    std::vector<exlib::string> patterns;
    patterns.push_back(pattern);

    return glob(patterns, retVal, std::move(ac));
}

}
