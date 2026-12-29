/**
 * Downloads one pinned release of Google's official `agy` program into the given folder.
 * To update, copy the version, the address and the hashes from the release manifests:
 * https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/linux_amd64.json
 * (and linux_arm64.json).
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";

const RELEASE_URL =
  "https://storage.googleapis.com/antigravity-public/antigravity-cli/1.6.4-4620199824064512";

const PACKAGES: Partial<Record<NodeJS.Architecture, { file: string; sha512: string }>> = {
  x64: {
    file: "linux-x64/cli_linux_x64.tar.gz",
    sha512:
      "ec5844c3130cd78b9ccdb10ec9bf6f6ec960933b4cc3efe7c23c6a80b4635591d2a4b3cc9d8e25c5afe0b60adddca3452cbea67112bade42f09240ad5e1d3272",
  },
  arm64: {
    file: "linux-arm/cli_linux_arm64.tar.gz",
    sha512:
      "4ccca64dd7eb8aafcc0513350f4d7f3b46c71c2a71751eca329a0c492b4c59fe627d9e741786dcba0fb02c70143747392eb1380573ce0629690868afee409265",
  },
};

const PACKED_NAME = "antigravity";

const [targetFolder] = Bun.argv.slice(2);
if (!targetFolder) throw new Error("Usage: bun install-antigravity.ts <folder>");

const release = PACKAGES[process.arch];
if (!release) throw new Error(`Antigravity has no pinned release for ${process.arch}`);

const response = await fetch(`${RELEASE_URL}/${release.file}`);
if (!response.ok) throw new Error(`Download failed with status ${response.status}`);
const archive = await response.arrayBuffer();

const sha512 = new Bun.CryptoHasher("sha512").update(archive).digest("hex");
if (sha512 !== release.sha512) throw new Error("The download does not match its pinned hash");

await mkdir(targetFolder, { recursive: true });
await Bun.$`tar -xzf - -C ${targetFolder} ${PACKED_NAME} < ${new Response(archive)}`;
await Bun.$`mv ${path.join(targetFolder, PACKED_NAME)} ${path.join(targetFolder, "agy")}`;
await Bun.$`chmod 755 ${path.join(targetFolder, "agy")}`;
