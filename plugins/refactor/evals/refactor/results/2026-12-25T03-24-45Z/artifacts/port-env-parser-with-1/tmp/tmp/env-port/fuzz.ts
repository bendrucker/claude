import { parse as before } from "./old";
import { parse as after } from "../../src/env";
const cases = ["A=1\nA=2", "A=#x", "A=a#b", "A=a #b", 'A="a\\nb"', "A='a\\nb'", 'A="x" # c', "A='x", 'A="l1\nl2"', "A=`x`", "export\tA=1", "export   A=1", "A B=1", "=v", "novalue\nB=1", "A=${B}", "B=1\nA=\"${B}\"", "B=1\nA='${B}'", "  # c=1", 'A="a"b"', "A=\nB=2", "A= 'q' ", "A = 1", "A=1=2", "A=1\r\nB=2\r\n", "__proto__=1", "constructor=1", "﻿A=1", 'A="', "A='", 'A=""', "A='a' 'b'", "A='a'b", 'A="#"', "A='#' # c", "export=1", "#A=1\nA=2", "A=$B", 'A=x"y"'];
const diffs = cases.filter((c) => JSON.stringify(before(c)) !== JSON.stringify(after(c)));
for (const c of diffs) console.log(JSON.stringify(c), "old", JSON.stringify(before(c)), "new", JSON.stringify(after(c)));
console.log(`${cases.length - diffs.length}/${cases.length} match`);
