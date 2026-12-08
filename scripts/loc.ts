import { countLoc, renderLoc } from "./loc/count.ts"

const report = countLoc(process.cwd())
console.log(process.argv.includes("--json") ? JSON.stringify(report, null, 2) : renderLoc(report))
