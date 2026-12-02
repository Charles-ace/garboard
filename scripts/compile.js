const fs = require("fs");
const path = require("path");
const solc = require("solc");

function compileContracts() {
  const root = path.resolve(__dirname, "..");
  function findImports(importPath) {
    const candidates = [
      path.resolve(root, importPath),
      path.resolve(root, "contracts", importPath),
      path.resolve(root, "node_modules", importPath),
      path.resolve(root, "node_modules", "@reactive", "src", importPath.replace(/^\.\.\//, "")),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return { contents: fs.readFileSync(c, "utf8") };
    }
    return { error: "File not found: " + importPath };
  }

  const input = {
    language: "Solidity",
    sources: {
      "contracts/GarboardAdapter.sol": {
        content: fs.readFileSync(path.join(root, "contracts", "GarboardAdapter.sol"), "utf8"),
      },
      "contracts/GarboardReactive.sol": {
        content: fs.readFileSync(path.join(root, "contracts", "GarboardReactive.sol"), "utf8"),
      },
    },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
    },
  };

  const out = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));
  if (out.errors && out.errors.some((e) => e.severity === "error")) {
    throw new Error(out.errors.map((e) => e.formattedMessage).join("\n"));
  }
  if (out.errors) {
    for (const w of out.errors) {
      if (w.severity === "warning") console.warn(w.formattedMessage);
    }
  }

  const buildDir = path.join(root, "artifacts");
  fs.mkdirSync(buildDir, { recursive: true });

  const adapter = out.contracts["contracts/GarboardAdapter.sol"].GarboardAdapter;
  const reactive = out.contracts["contracts/GarboardReactive.sol"].GarboardReactive;

  fs.writeFileSync(path.join(buildDir, "GarboardAdapter.json"), JSON.stringify(adapter, null, 2));
  fs.writeFileSync(path.join(buildDir, "GarboardReactive.json"), JSON.stringify(reactive, null, 2));

  return { GarboardAdapter: adapter, GarboardReactive: reactive };
}

if (require.main === module) {
  const res = compileContracts();
  console.log("Compiled GarboardAdapter bytecode bytes:", res.GarboardAdapter.evm.bytecode.object.length / 2);
  console.log("Compiled GarboardReactive bytecode bytes:", res.GarboardReactive.evm.bytecode.object.length / 2);
}

module.exports = { compileContracts };
