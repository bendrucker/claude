// slug <words...>: lowercase, dash-separated slug of the arguments
const text = process.argv.slice(2).join(" ");
console.log(text.replace(/[A-Z]/g, (c) => c.toLowerCase()).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""));
