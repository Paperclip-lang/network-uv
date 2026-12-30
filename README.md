# @network/uv

`@network/uv` provides TCP listeners and connections for the [`@utils/uv-core`](https://github.com/Paperclip-lang/utils-uv-core) event loop. The application creates and drives the context. TCP uses the same native bridge as the core package, so applications can share the context across packages.

## TCP API

- Construct `new TcpListener(context, port)` and check `openStatus()`. The prototype binds to `127.0.0.1`. Port zero requests an ephemeral port. Use `listener.localPort(context)` to read it.
- Drain events through `context.nextEvent()`. An accept event supplies a connection handle. Construct `new TcpConnection(event)` from an accept or subsequent connection event and use `read(context)`, `write(context, bytes)` or `close(context)` with the original context.
- Wait for a read event or write completion before issuing another operation on that connection. Each read or write transfers up to 16 KiB. Close the connection after an end event or connection error. Close the context when the application is finished.

## Run the echo example from source

Before registry publication, place the two package sources in `paper_modules/@utils/uv-core` and `paper_modules/@network/uv` in the project running the example. Each directory needs its `paperclip.json` and `src/`. With the two repositories checked out next to each other, [build the core bridge](https://github.com/Paperclip-lang/utils-uv-core#build-and-run) and then run these commands from the network repository.

```sh
cmake --install ../utils-uv-core/build --component bridge --prefix build
paper build examples/echo.paper -O2 -o build/echo
(cd build && ./echo)
```

On Windows, use `build/echo.exe` as the output and run `.\echo.exe` from `build`. The process starts on an ephemeral port and prints it before waiting for connections. The two-client test in the core checkout can also run against this example. Set `UV_CORE_ECHO` to the absolute path of the network echo executable and run `node --test ../utils-uv-core/tests/echo.test.mjs`.
