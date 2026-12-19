import resolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";
import typescript from "@rollup/plugin-typescript";

const dev = process.env.ROLLUP_WATCH === "true";

export default {
  input: "src/wp-lens-card.ts",
  output: { file: "dist/wp-lens-card.js", format: "es", sourcemap: dev },
  plugins: [
    resolve(),
    typescript({ tsconfig: "./tsconfig.json", declaration: false, sourceMap: dev }),
    !dev && terser({ format: { comments: false } }),
  ],
  onwarn(warning, warn) {
    if (warning.code === "CIRCULAR_DEPENDENCY") return;
    warn(warning);
  },
};
