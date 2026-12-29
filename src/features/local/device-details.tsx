import { useEffect, useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { formatBytes } from "@/lib/format";
import { readStorageRoom, type DeviceInfo, type StorageRoom } from "./device-info";
import { useInstalls } from "./installs";

const HIDDEN = "naršyklė neatskleidžia";

const describeGpu = ({ description, vendor, architecture }: DeviceInfo): string | null =>
  description ?? ([vendor, architecture].filter(Boolean).join(" ") || null);

const describeSupport = (isSupported: boolean | null): string | null =>
  isSupported === null ? null : isSupported ? "yra" : "nėra";

const formatKnownBytes = (bytes: number | null): string | null =>
  bytes === null ? null : formatBytes(bytes);

/** Null while the browser counts, and also when it does not tell. */
const useStorageRoom = (): StorageRoom | null => {
  const [room, setRoom] = useState<StorageRoom | null>(null);
  const installs = useInstalls();
  useEffect(() => {
    // Each download or removal changes the free space.
    if (installs) void readStorageRoom().then(setRoom);
  }, [installs]);
  return room;
};

const listParameters = (device: DeviceInfo, room: StorageRoom | null) =>
  [
    ["Vaizdo plokštė", describeGpu(device)],
    ["Didžiausias buferis", formatKnownBytes(device.maxBufferBytes)],
    ["Didžiausias susietas buferis", formatKnownBytes(device.maxBindingBytes)],
    ["16 bitų skaičiavimai (shader-f16)", describeSupport(device.hasF16)],
    [
      "Įrenginio atmintis, kaip praneša naršyklė",
      device.memoryGb === null ? null : `${device.memoryGb} GB`,
    ],
    ["Procesoriaus gijos", device.cores === null ? null : String(device.cores)],
    ["Laisva vieta naršyklėje (įvertis)", room && formatBytes(room.freeBytes)],
  ] as const;

/** What the browser tells about this device. A hidden value stays hidden, without a guess. */
export const DeviceDetails = ({ device }: { readonly device: DeviceInfo }) => {
  const room = useStorageRoom();
  return (
    <Disclosure title={`Aptikti parametrai · ${describeGpu(device) ?? HIDDEN}`}>
      <dl className="grid min-w-0 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        {listParameters(device, room).map(([label, value]) => (
          <div key={label} className="grid min-w-0 grid-cols-subgrid py-1 sm:col-span-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular-nums [overflow-wrap:anywhere]">{value ?? HIDDEN}</dd>
          </div>
        ))}
      </dl>
      <p className="pt-2 text-xs text-muted-foreground">
        WebGPU nepraneša, kiek atminties turi vaizdo plokštė. Todėl modelių tinkamumas yra įvertis
        pagal šias ribas, o ne draudimas.
      </p>
    </Disclosure>
  );
};
