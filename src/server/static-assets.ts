import path from "node:path";

const IMMUTABLE = "public, max-age=31536000, immutable";
const REVALIDATE = "no-cache";
/** These paths keep their name between builds, so browsers must always ask for a newer copy. */
const STABLE_NAMES =
  /^\/(?:index\.html|sw\.js|build\.json|manifest\.webmanifest|icons\/.*|inference\/.*)$/;

export const loadBuildId = async (distDir: string): Promise<string> => {
  const file = Bun.file(path.join(distDir, "build.json"));
  if (!(await file.exists())) throw new Error("dist/ is missing. Run `bun run build` first.");
  return (await file.json()).buildId;
};

const serve = (pathname: string, filePath: string): Response =>
  new Response(Bun.file(filePath), {
    headers: {
      "cache-control": STABLE_NAMES.test(pathname) ? REVALIDATE : IMMUTABLE,
    },
  });

export const createStaticHandler = async (
  distDir: string,
): Promise<(pathname: string) => Response> => {
  const files = new Map<string, string>();
  for await (const file of new Bun.Glob("**/*").scan(distDir)) {
    files.set(`/${file.replaceAll("\\", "/")}`, path.join(distDir, file));
  }

  return (pathname) => {
    const filePath = files.get(pathname);
    if (filePath) return serve(pathname, filePath);
    const indexPath = files.get("/index.html");
    const isPage = path.posix.extname(pathname) === "";
    if (isPage && indexPath) return serve("/index.html", indexPath);
    return new Response("Not found", { status: 404 });
  };
};
