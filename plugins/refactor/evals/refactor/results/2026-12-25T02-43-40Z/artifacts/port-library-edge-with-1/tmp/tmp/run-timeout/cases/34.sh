cd "$ROOT" && bun -e 'import {run} from "./lib/run"; console.log(JSON.stringify(await run(["sleep","0.3"], {timeoutMs: 4294967301})))'
