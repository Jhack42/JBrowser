import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const devOutput = path.join(projectRoot, ".next", "dev");
const expectedOutput = path.resolve(projectRoot, ".next", "dev");

if (devOutput !== expectedOutput || !devOutput.startsWith(`${projectRoot}${path.sep}`)) {
	throw new Error(`Refusing to remove an unexpected Next.js dev output path: ${devOutput}`);
}

rmSync(devOutput, { recursive: true, force: true });
