# @relay/notifier

Relays webhook payloads to the notification queue. Rejects a payload larger than `MAX_BODY`, a size such as `512KiB` or `2MiB` (default `1MiB`), parsed by `@relay/bytes`. `KB`/`MB`/`GB` are decimal (1000-based) and `KiB`/`MiB`/`GiB` are 1024-based.

```
bun src/main.ts serve          # listen on $PORT
bun src/main.ts check <file>   # would this payload be accepted?
```
