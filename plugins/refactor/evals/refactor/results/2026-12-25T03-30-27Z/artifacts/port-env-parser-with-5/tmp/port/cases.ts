import { writeFileSync } from "node:fs";
const cases = ["# ports\nPORT=8080\n\nNAME='the api'\nexport REGION=eu\n", "A=1\nA=2", "A=#x", "A=a #b", 'A="x\\ny"', "P=1\nA=${P}", "P=1\nA='${P}'", 'A="l1\nl2"', "A=`x`", 'A="x" # c', 'A="x', 'A="', "A=\"a\"b\"", "A='a'b'", "A=", "A", "=v", "A: 1", "A: b=1", "A B=1", "A.B-C=1", "A-B: c=d", "1A=1", "export\tA=1", "export=1", "export A", "﻿A=1", "A=1\rB=2", "__proto__=1", "A=$P", "A=1\r\nB=2\r\n", "A = ' x ' ", "A==b", "A= x ", "#A=1\n  # B=2"];
cases.forEach((c, i) => writeFileSync(`tmp/port/inputs/case-${String(i).padStart(2, "0")}.env`, c));
