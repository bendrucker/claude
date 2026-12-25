import { parseEnv } from "node:util";
for (const t of ["K= x", "K=  x", "K=x  ", "K=   x   ", "K=\t\tx\t\t", "K=  'x'  ", "  K  =  x  ", "K= x "]) console.log(JSON.stringify(t), JSON.stringify(parseEnv(t)));
