const version: string = release.latest;
if (!version) throw new Error("release.json has no latest version");
