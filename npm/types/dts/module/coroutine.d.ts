/// <reference path="../_import/_fibjs.d.ts" />
/// <reference path="../interface/Lock.d.ts" />
/// <reference path="../interface/Semaphore.d.ts" />
/// <reference path="../interface/Condition.d.ts" />
/// <reference path="../interface/Event.d.ts" />
/// <reference path="../interface/Fiber.d.ts" />
/**
 * @description The fiber runtime: fiber creation and scheduling, parallel execution and fiber-level
 * synchronization primitives
 *
 *  fibjs runs JavaScript on fibers instead of a callback-based event loop. A fiber is a user-level
 *  lightweight thread inside one isolate: it owns a JavaScript call stack, it is scheduled by the
 *  runtime rather than by the operating system, and it shares the heap and the globals with every
 *  other fiber of that isolate. This module creates and controls fibers, and the rest of fibjs is
 *  built on them: synchronous calls such as fs.readFile block only the calling fiber, while timers,
 *  I/O completions and server connections are dispatched on fibers created by the runtime.
 *
 *  Capabilities:
 *
 *  - **Fiber management**: `start` creates a fiber, `current` returns the running one, `fibers`
 *  lists the live ones and `spareFibers` tunes the cached fiber pool;
 *  - **Concurrent execution**: the `parallel` overloads run functions or data items on several
 *  fibers and collect the results, optionally limiting the number of concurrent fibers;
 *  - **Scheduling**: `sleep` suspends the current fiber and gives the CPU back to the other fibers;
 *  - **Synchronization primitives**: the `Lock`, `Semaphore`, `Condition` and `Event` classes
 *  coordinate fibers that share state;
 *  - **Isolate identity**: `vmid` returns the id of the current isolate.
 *
 *  Concepts:
 *
 *  - **Cooperative scheduling**: fibers are never preempted. A fiber keeps the CPU until it blocks
 *  — by calling `sleep`, waiting for I/O, acquiring a lock, joining another fiber or returning —
 *  and only then does the runtime switch to the next runnable fiber. `coroutine.start` queues the
 *  new fiber instead of running it, so the statements after `start` execute first and the new fiber
 *  starts at the next suspension point of its creator.
 *  - **Blocking APIs are fiber-local**: a synchronous fibjs call blocks the calling fiber only; the
 *  other fibers keep running, which is what makes sequential-looking I/O code correct and readable.
 *  See the fs and net modules for that call style.
 *  - **Fiber identity and local storage**: inside a fiber, `this` is the Fiber object returned by
 *  `coroutine.start`, and `coroutine.current()` returns the same object. Properties set on it are
 *  fiber-local storage. A new fiber does not inherit the properties of the fiber that created it.
 *  - **Fibers and async/await**: an `async` function runs on the fiber that calls it, and `await`
 *  suspends only that fiber, so blocking calls and promises can be mixed freely. Members marked
 *  `async` in this manual also have an `...Async` promise alias, and `coroutine.promises` mirrors
 *  the module with promise-returning members.
 *  - **Fibers and threads**: fibers are concurrent but not parallel — two fibers never run
 *  JavaScript at the same time, so they cannot race at the machine level. CPU-bound work that must
 *  use several cores belongs to worker_threads, which creates a separate isolate and exchanges
 *  structured-clone messages; see the Worker class.
 *  - **Isolates**: the main process and every Worker form an isolate with its own fibers, its own
 *  `vmid` and its own fiber id sequence. A Fiber object belongs to the isolate that created it and
 *  cannot be used from another one.
 *  - **Stack**: every fiber has its own fixed-size stack, much smaller than the main thread stack,
 *  and deep recursion inside a fiber throws `RangeError`; start a new fiber when a call chain needs
 *  more room.
 *  - **Process lifetime**: a queued or suspended fiber keeps the process alive, so a fiber blocked
 *  on a lock, a condition or an Event that is never set prevents the script from exiting.
 *  - **Model**: the closest equivalents elsewhere are the event loop with
 *  promises (one logical thread per isolate, but every suspension point must be written as a
 *  callback or an `await`) and `worker_threads` (real threads with message passing). `Atomics.wait`
 *  blocks an OS thread, while `sleep` blocks a single fiber.
 *
 *  Import:
 *  ```JavaScript
 *  const coroutine = require('coroutine'); // also a global in `fibjs -e` scripts
 *  ```
 *
 *  Example 1 — start a fiber and wait for its result:
 *  ```JavaScript
 *  const coroutine = require('coroutine');
 *
 *  const order = [];
 *
 *  const task = coroutine.start(function (a, b) {
 *      order.push('fiber: ' + (a + b));
 *      order.push('fiber reads this.state: ' + this.state);
 *      this.result = a + b;
 *  }, 100, 200);
 *
 *  task.state = 'ready';
 *  order.push('main continues before the fiber starts');
 *  task.join();
 *  order.push('joined with result ' + task.result);
 *
 *  console.log(order.join('\n'));
 *  ```
 *  will output:
 *  ```sh
 *  main continues before the fiber starts
 *  fiber: 300
 *  fiber reads this.state: ready
 *  joined with result 300
 *  ```
 *
 *  Example 2 — the sleeping order of two fibers:
 *  ```JavaScript
 *  const coroutine = require('coroutine');
 *
 *  const log = [];
 *
 *  function worker(name, ms) {
 *      log.push(name + ' starts');
 *      coroutine.sleep(ms);
 *      log.push(name + ' wakes up');
 *  }
 *
 *  coroutine.start(worker, 'A', 60);
 *  coroutine.start(worker, 'B', 20);
 *
 *  log.push('main yields for 120ms');
 *  coroutine.sleep(120);
 *  console.log(log.join('\n'));
 *  ```
 *  will output:
 *  ```sh
 *  main yields for 120ms
 *  A starts
 *  B starts
 *  B wakes up
 *  A wakes up
 *  ```
 *
 *  Example 3 — a fiber that starts and joins nested fibers:
 *  ```JavaScript
 *  const coroutine = require('coroutine');
 *
 *  function inner(n) {
 *      const child = coroutine.start(function () {
 *          coroutine.sleep(5);
 *          this.value = n * 2;
 *      });
 *      child.join(); // the child runs while this fiber waits here
 *      return child.value;
 *  }
 *
 *  const outer = coroutine.start(function () {
 *      console.log('inner(1):', inner(1));
 *      console.log('inner(2):', inner(2));
 *  });
 *
 *  outer.join();
 *  console.log('nested fibers finished');
 *  ```
 *  will output:
 *  ```sh
 *  inner(1): 2
 *  inner(2): 4
 *  nested fibers finished
 *  ```
 *
 *  Example 4 — bounded parallel execution:
 *  ```JavaScript
 *  const coroutine = require('coroutine');
 *
 *  let running = 0;
 *  let peak = 0;
 *
 *  const squares = coroutine.parallel([1, 2, 3, 4, 5, 6], function (n) {
 *      running++;
 *      if (running > peak)
 *          peak = running;
 *      coroutine.sleep(10);
 *      running--;
 *      return n * n;
 *  }, 2);
 *
 *  console.log('squares:', squares.join(','));
 *  console.log('peak concurrency:', peak);
 *  ```
 *  will output:
 *  ```sh
 *  squares: 1,4,9,16,25,36
 *  peak concurrency: 2
 *  ```
 *
 */
declare module 'coroutine' {
    /**
     * @description Reference to the Lock class
     *
     *      A Lock provides mutual exclusion between fibers: one fiber owns it at a time, other fibers that
     *      call `acquire` wait until it is released, and the same fiber may acquire it more than once. Use
     *      a lock around any state that several fibers read and write across a suspension point; see the
     *      Lock class.
     *
     */
    const Lock: typeof Class_Lock;

    type Lock = Class_Lock;

    /**
     * @description Reference to the Semaphore class
     *
     *      A Semaphore is a counting lock: `post` adds a permit, `wait` consumes one and waits when none
     *      is left, and permits may be posted by any fiber instead of only by the owner. Use it to limit
     *      concurrency or to hand work between fibers; see the Semaphore class.
     *
     */
    const Semaphore: typeof Class_Semaphore;

    type Semaphore = Class_Semaphore;

    /**
     * @description Reference to the Condition class
     *
     *      A Condition lets fibers wait until shared state becomes true: `wait` releases its lock and
     *      parks the fiber, and `notify`/`notifyAll` wake the waiters after the state has been changed.
     *      Use it instead of polling with `sleep`; see the Condition class.
     *
     */
    const Condition: typeof Class_Condition;

    type Condition = Class_Condition;

    /**
     * @description Reference to the Event class
     *
     *      An Event is a broadcast gate: `wait` parks a fiber until `set` is called, and one `set` wakes
     *      every waiter at once. It carries no count and no payload, so it is the simplest way to start or
     *      finish a group of fibers; see the Event class.
     *
     */
    const Event: typeof Class_Event;

    type Event = Class_Event;

    /**
     * @description Starts a fiber and returns its Fiber object
     *
     *      The new fiber is queued, not executed immediately: it starts running when the current fiber
     *      yields — for example by calling `sleep` or `join` — or when the current script ends. The values
     *      in `args` are passed to `func` as they are, and inside the fiber `this` is the returned Fiber
     *      object, so properties set on that object before or after `start` are its fiber-local storage.
     *
     *      An exception that escapes `func` does not propagate to the caller or to `join`: it is printed
     *      to stderr with the fiber stack, the fiber ends, and the rest of the process keeps running.
     *
     *      Example — arguments, fiber-local state and the deferred start:
     *      ```JavaScript
     *      const coroutine = require('coroutine');
     *
     *      const order = [];
     *
     *      const task = coroutine.start(function (a, b) {
     *          order.push('fiber: ' + (a + b));
     *          order.push('fiber reads this.state: ' + this.state);
     *          this.result = a + b;
     *      }, 100, 200);
     *
     *      task.state = 'ready';
     *      order.push('main continues before the fiber starts');
     *      task.join();
     *      order.push('joined with result ' + task.result);
     *
     *      console.log(order.join('\n'));
     *      ```
     *      will output:
     *      ```sh
     *      main continues before the fiber starts
     *      fiber: 300
     *      fiber reads this.state: ready
     *      joined with result 300
     *      ```
     *
     *      @param func the function executed by the new fiber
     *      @param args arguments passed to the function inside the new fiber
     *      @return the Fiber object of the new fiber
     *
     */
    function start(func: (...args: any[])=>void, ...args: any[]): Class_Fiber;

    /**
     * @description Runs a set of functions in parallel and returns their results
     *
     *      The four call forms of `parallel` are:
     *
     *      - `parallel(funcs, fibers)` — an array of functions, each called without arguments;
     *      - `parallel(datas, func, fibers)` — `func(data)` is called once per element of the data array;
     *      - `parallel(func, num, fibers)` — `func(index)` is called `num` times with 0-based indexes;
     *      - `parallel(...funcs)` — the functions given directly as arguments.
     *
     *      The calling fiber blocks until every task has finished, and the result array keeps the input
     *      order no matter in which order the tasks complete. A task that returns a value stores it in
     *      the array; a task that returns nothing leaves the slot `undefined`. An empty input returns an
     *      empty array. `fibers` limits how many tasks run at the same time; values that are not positive
     *      or that exceed the number of tasks mean "one fiber per task". An entry that is not a function,
     *      or a non-array first argument, throws `TypeError` (20004).
     *
     *      The tasks run on fibers of the same isolate, so they are concurrent but not parallel:
     *      CPU-bound tasks still share the one JavaScript thread. Use worker_threads when several cores
     *      are required. The async context of the calling fiber (see AsyncLocalStorage) is propagated to
     *      the tasks.
     *
     *      If a task throws, its error is printed as an uncaught fiber exception, the remaining tasks
     *      still run to completion, and this call then throws `Error` (20020, internal error); the
     *      individual results are lost.
     *
     *      @param funcs array of functions to run in parallel
     *      @param fibers maximum number of concurrent fibers, one per task by default
     *      @return array of results in the order of the input
     *
     */
    function parallel(funcs: any[], fibers?: number): any[];

    /**
     * @description Runs a function over a set of data in parallel and returns the results
     *
     *      `func` is called once per element of the data array and receives that element as its only
     *      argument; the results stay in the order of the input. The optional `fibers` argument limits the
     *      concurrency exactly like the array-of-functions form; see `parallel(funcs, fibers)` for the
     *      scheduling, error and concurrency rules.
     *
     *      Example — results keep the input order even though the tasks finish out of order:
     *      ```JavaScript
     *      const coroutine = require('coroutine');
     *
     *      const result = coroutine.parallel([5, 1, 4, 2], function (v) {
     *          coroutine.sleep(v * 5); // the first task takes the longest
     *          return v;
     *      });
     *
     *      console.log('result:', result.join(','));
     *      ```
     *      will output:
     *      ```sh
     *      result: 5,1,4,2
     *      ```
     *
     *      @param datas array of data processed in parallel
     *      @param func the function called once per data element
     *      @param fibers maximum number of concurrent fibers, one per element by default
     *      @return array of results in the order of the input
     *
     */
    function parallel(datas: any[], func: (data: any)=>any, fibers?: number): any[];

    /**
     * @description Runs a function num times in parallel and returns the results
     *
     *      `func` is called `num` times and receives the task index (`0` … `num - 1`) as its only
     *      argument; the results stay in index order. The optional `fibers` argument limits the
     *      concurrency exactly like the array-of-functions form; see `parallel(funcs, fibers)` for the
     *      scheduling, error and concurrency rules. A `num` of 0 returns an empty array.
     *
     *      @param func the function called once per index
     *      @param num number of tasks
     *      @param fibers maximum number of concurrent fibers, one per task by default
     *      @return array of results in index order
     *
     */
    function parallel(func: (index: number)=>any, num: number, fibers?: number): any[];

    /**
     * @description Runs the given functions in parallel and returns their results
     *
     *      Each argument is a function without parameters; the call is equivalent to
     *      `parallel([func1, func2, ...])`, and the results stay in argument order; see
     *      `parallel(funcs, fibers)` for the scheduling, error and concurrency rules.
     *      @param funcs the functions to run in parallel
     *      @return array of results in argument order
     *
     */
    function parallel(...funcs: any[]): any[];

    /**
     * @description Returns the Fiber object of the calling fiber
     *
     *      Inside a fiber the returned object is the one that `coroutine.start` returned and that the
     *      fiber function receives as `this`, so it can be used directly as fiber-local storage. In the
     *      main script the returned object is the main fiber, which is also listed in `fibers`.
     *
     *      Example — the current fiber is the same object as the one held by the caller:
     *      ```JavaScript
     *      const coroutine = require('coroutine');
     *
     *      function worker() {
     *          const self = coroutine.current();
     *          self.name = 'worker-1';
     *          console.log('same object as this:', self === this);
     *      }
     *
     *      const task = coroutine.start(worker);
     *      task.join();
     *      console.log('property visible outside:', task.name);
     *      ```
     *      will output:
     *      ```sh
     *      same object as this: true
     *      property visible outside: worker-1
     *      ```
     *
     *      @return the Fiber object of the calling fiber
     *
     */
    function current(): Class_Fiber;

    /**
     * @description Pauses the current fiber for the specified time
     *
     *      While the fiber is suspended the runtime runs the other fibers, and pending timers keep the
     *      process alive until the sleep finishes. `ms` defaults to 0: a value that is not positive
     *      (`0`, a negative number or no argument at all) does not wait but simply yields the CPU for one
     *      scheduling round. `sleepAsync(ms)` is the promise form and does not block the calling fiber.
     *
     *      Example — yielding with no delay and sleeping with a deadline:
     *      ```JavaScript
     *      const coroutine = require('coroutine');
     *
     *      let ran = false;
     *      coroutine.start(() => { ran = true; });
     *
     *      coroutine.sleep(); // no argument: yield the CPU once
     *      console.log('queued fiber had a chance to run:', ran);
     *
     *      const start = Date.now();
     *      coroutine.sleep(30);
     *      console.log('slept for at least 25ms:', Date.now() - start >= 25);
     *      ```
     *      will output:
     *      ```sh
     *      queued fiber had a chance to run: true
     *      slept for at least 25ms: true
     *      ```
     *
     *      @param ms pause time in milliseconds; 0 or less only yields the CPU
     *
     */
    function sleep(ms?: number): void;

    function sleep(callback: (err: Error | undefined | null)=>any): void;

    function sleep(ms: number, callback: (err: Error | undefined | null)=>any): void;

    /**
     * @description Pauses the current fiber for the specified time
     *
     *      While the fiber is suspended the runtime runs the other fibers, and pending timers keep the
     *      process alive until the sleep finishes. `ms` defaults to 0: a value that is not positive
     *      (`0`, a negative number or no argument at all) does not wait but simply yields the CPU for one
     *      scheduling round. `sleepAsync(ms)` is the promise form and does not block the calling fiber.
     *
     *      Example — yielding with no delay and sleeping with a deadline:
     *      ```JavaScript
     *      const coroutine = require('coroutine');
     *
     *      let ran = false;
     *      coroutine.start(() => { ran = true; });
     *
     *      coroutine.sleep(); // no argument: yield the CPU once
     *      console.log('queued fiber had a chance to run:', ran);
     *
     *      const start = Date.now();
     *      coroutine.sleep(30);
     *      console.log('slept for at least 25ms:', Date.now() - start >= 25);
     *      ```
     *      will output:
     *      ```sh
     *      queued fiber had a chance to run: true
     *      slept for at least 25ms: true
     *      ```
     *
     *      @param ms pause time in milliseconds; 0 or less only yields the CPU
     *
     */
    function sleepSync(ms?: number): void;

    /**
     * @description Pauses the current fiber for the specified time
     *
     *      While the fiber is suspended the runtime runs the other fibers, and pending timers keep the
     *      process alive until the sleep finishes. `ms` defaults to 0: a value that is not positive
     *      (`0`, a negative number or no argument at all) does not wait but simply yields the CPU for one
     *      scheduling round. `sleepAsync(ms)` is the promise form and does not block the calling fiber.
     *
     *      Example — yielding with no delay and sleeping with a deadline:
     *      ```JavaScript
     *      const coroutine = require('coroutine');
     *
     *      let ran = false;
     *      coroutine.start(() => { ran = true; });
     *
     *      coroutine.sleep(); // no argument: yield the CPU once
     *      console.log('queued fiber had a chance to run:', ran);
     *
     *      const start = Date.now();
     *      coroutine.sleep(30);
     *      console.log('slept for at least 25ms:', Date.now() - start >= 25);
     *      ```
     *      will output:
     *      ```sh
     *      queued fiber had a chance to run: true
     *      slept for at least 25ms: true
     *      ```
     *
     *      @param ms pause time in milliseconds; 0 or less only yields the CPU
     *
     */
    function sleepAsync(ms?: number): Promise<void>;

    /**
     * @description Returns the live fibers of the current isolate
     *
     *      The result is a snapshot array that includes the calling fiber; it shrinks as fibers finish and
     *      grows as they are started. A fiber remains listed until its function returns or throws.
     *
     *      Example — inspecting the live fibers:
     *      ```JavaScript
     *      const coroutine = require('coroutine');
     *
     *      const task = coroutine.start(function () { coroutine.sleep(40); });
     *      coroutine.sleep(); // let the new fiber start
     *      const live = coroutine.fibers;
     *
     *      console.log('includes the current fiber:', live.indexOf(coroutine.current()) >= 0);
     *      console.log('includes the new fiber:', live.some((fb) => fb.id === task.id));
     *
     *      task.join();
     *      console.log('live fibers now:', coroutine.fibers.length);
     *      ```
     *      will output:
     *      ```sh
     *      includes the current fiber: true
     *      includes the new fiber: true
     *      live fibers now: 1
     *      ```
     *
     */
    const fibers: Class_Fiber[];

    /**
     * @description Maximum number of idle worker fibers kept per isolate; the default is 256
     *
     *      The runtime caches the fibers whose jobs have finished and reuses them for the next job instead
     *      of creating an OS-level fiber each time. A larger pool absorbs bursts of short jobs, such as
     *      server request handlers, at the cost of idle stacks; a smaller pool lowers the memory watermark
     *      but makes new jobs allocate a fiber. The value is a process-wide setting (each isolate applies
     *      it to its own pool) and is not validated, so keep it non-negative. It is an extension.
     *
     */
    var spareFibers: number;

    /**
     * @description Id of the current isolate
     *
     *      The main process is isolate 1, and every Worker created with worker_threads receives the next
     *      number, so `vmid` distinguishes the isolates of a process. It is typically used to derive
     *      per-isolate resources such as the ports or directories of a test run.
     *
     */
    const vmid: number;

}

