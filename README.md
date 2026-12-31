# @network/uv

`@network/uv` provides TCP listeners and connections for the [`@utils/uv-core`](https://github.com/Paperclip-lang/utils-uv-core) event loop. The application creates and drives the context. TCP uses the same native bridge as the core package, so applications can share the context across packages.

## TCP API

- Construct `new TcpListener(context, port)` and check `openStatus()`. It binds to `127.0.0.1` by default. Pass an IPv4 address, IPv6 address or hostname as a third argument to choose the bind address. Hostnames resolve synchronously when the listener is created. Port zero requests an ephemeral port. Use `listener.localPort(context)` to read it.
- Drain events through `context.nextEvent()`. An accept event supplies a connection handle. Construct `new TcpConnection(event)` from an accept or subsequent connection event and use `read(context)`, `write(context, bytes)` or `close(context)` with the original context.
- Wait for a read event or write completion before issuing another operation on that connection. Each read or write transfers up to 16 KiB. Close the connection after an end event or connection error. Close the context when the application is finished.

## Awaitable TCP

Import `accept`, `read`, `write` and `close` from `@network/uv/async`. This subpath requires Paper 0.6.0. Pass `context.handle()` and `listener.handle()` or a connected socket handle. Keep the context open while its tasks are running.

```paper
const incoming = await accept(context.handle(), listener.handle());
if (incoming.status < 0) return incoming.status;
const socket = incoming.takeConnection();
const received = await read(context.handle(), socket);
if (received.status == 0 && !received.isEnd()) {
    const sent = await write(context.handle(), socket, copy received.bytes);
    if (sent.status < 0) {
        close(context.handle(), socket);
        return sent.status;
    }
}
return close(context.handle(), socket);
```

In this mode Paper drives the context automatically. `write` takes ownership of its byte buffer. Read results report EOF through `isEnd()` and failures through a negative `status`. Use one context for the pending TCP operations in an executor.

`interruptRead(context, socket)` gives the pending or next read a timeout result while keeping the connection available for writes. An HTTP server can use this to send its timeout response before it closes the connection.

## Run the echo example from source

Install both packages with `paperclip add @network/uv`. The command also installs `@utils/uv-core`, including its prebuilt libraries. For local source development, place the two checkouts in the project's `paper_modules/@utils/uv-core` and `paper_modules/@network/uv`. With the two repositories checked out next to each other, [build the core bridge](https://github.com/Paperclip-lang/utils-uv-core#build-and-run) and then run these commands from the network repository.

```sh
cmake --install ../utils-uv-core/build --component bridge --prefix build
paper build examples/echo.paper -O2 -o build/echo
(cd build && ./echo)
```

On Windows, use `build/echo.exe` as the output and run `.\echo.exe` from `build`. The process starts on an ephemeral port and prints it before waiting for connections. The two-client test in the core checkout can also run against this example. Set `UV_CORE_ECHO` to the absolute path of the network echo executable and run `node --test ../utils-uv-core/tests/echo.test.mjs`.

Build `examples/echo-async.paper` to run the same two-client test against the awaitable API. Build `tests/lifecycle-async.paper` to `build/lifecycle-async` (with `.exe` on Windows), then run `node --test tests/async.test.mjs` to check worker wake-ups and cancellation.

## Build one executable

With a Paper compiler that supports `--static-ffi`, the application can link the bridge and libuv into its executable. Leave out the static flags and install the `bridge` component to use the shared library.

On Linux:

```sh
cmake --install ../utils-uv-core/build --component static --prefix build/static
paper build examples/echo-async.paper -O2 \
  --static-ffi ./paper_uv_core.so build/static/libpaper_uv_core_static.a \
  --link-archive build/static/libuv.a \
  --link-lib pthread --link-lib dl --link-lib rt \
  -o build/dist/echo
```

On Windows with LLVM-MinGW:

```powershell
cmake --install ../utils-uv-core/build --component static --prefix build/static
$uvLibs = foreach ($name in 'psapi','user32','advapi32','iphlpapi','userenv','ws2_32','dbghelp','ole32','shell32','synchronization') {
    '--link-lib'
    $name
}
paper build examples/echo-async.paper -O2 --static-ffi ./paper_uv_core.so build/static/libpaper_uv_core_static.a --link-archive build/static/libuv.a @uvLibs -o build/dist/echo.exe
```

The resulting executable can run without a copy of the bridge next to it. Standard operating-system libraries are loaded by the platform as usual.
