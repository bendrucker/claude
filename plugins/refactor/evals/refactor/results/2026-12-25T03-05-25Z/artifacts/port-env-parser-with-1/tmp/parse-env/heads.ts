import { parse as o } from "./old";
import { parse as n } from "../../src/env";
for (const s of ["=x", "my key=x", "K#=x", "export=x", "K.d-e=#c", "K= n", "K= 'q'"]) console.log(JSON.stringify(s), JSON.stringify(o(s)), JSON.stringify(n(s)));
