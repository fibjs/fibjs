/*
 * ModuleEvalState.h
 *
 * Shared between the module loaders and the isolate microtask dispatcher.
 */

#pragma once

#include "v8.h"
#include <vector>

namespace fibjs {

class Isolate;

// Record the modules belonging to one in-flight v8::Module::Evaluate() call.
// V8's InnerModuleEvaluation() requires that no job resumes or completes a
// module in the graph until the whole DFS has returned and every module has
// been transitioned out of kEvaluating.  The microtask dispatcher consults
// these scopes to keep those jobs queued while a graph is still evaluating.
void PushEvalModuleScope(Isolate* isolate,
    std::vector<v8::Global<v8::Module>>&& modules);
void PopEvalModuleScope(Isolate* isolate);

}
