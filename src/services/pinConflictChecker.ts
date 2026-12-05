import {
  normalizeGpioNumber,
  resolveBoardPinout,
  type BoardPinDef,
} from "./boardPinouts";

export type ConflictSeverity = "error" | "warning" | "info";

export interface PinUsage {
  pinKey: string;
  rawToken: string;
  role: string;
  filePath: string;
  line: number;
  snippet: string;
  isOutput?: boolean;
}

export interface PinConflictFinding {
  id: string;
  severity: ConflictSeverity;
  pinKey: string;
  title: string;
  detail: string;
  usages: PinUsage[];
}

export interface PinScanReport {
  boardName: string;
  mcu: string;
  scannedFiles: number;
  totalUsages: number;
  findings: PinConflictFinding[];
  usages: PinUsage[];
}

function buildPinLookup(boardId?: string): {
  boardName: string;
  mcu: string;
  byKey: Map<string, BoardPinDef>;
} {
  const pinout = resolveBoardPinout(boardId);
  const byKey = new Map<string, BoardPinDef>();
  for (const pin of [...pinout.leftPins, ...pinout.rightPins]) {
    const key =
      normalizeGpioNumber(pin.gpio) ?? normalizeGpioNumber(pin.label);
    if (key && !byKey.has(key)) {
      byKey.set(key, pin);
    }
  }
  return { boardName: pinout.name, mcu: pinout.mcu, byKey };
}

function extractPinUsagesFromSource(filePath: string, content: string): PinUsage[] {
  const usages: PinUsage[] = [];
  const lines = content.split(/\r?\n/);

  const pushUsage = (
    rawToken: string,
    role: string,
    lineNum: number,
    snippet: string,
    isOutput?: boolean
  ) => {
    const key = normalizeGpioNumber(rawToken);
    if (!key) return;
    usages.push({
      pinKey: key,
      rawToken: rawToken.trim(),
      role,
      filePath,
      line: lineNum,
      snippet: snippet.trim(),
      isOutput,
    });
  };

  lines.forEach((lineText, idx) => {
    const trimmed = lineText.trim();
    if (
      !trimmed ||
      trimmed.startsWith("//") ||
      trimmed.startsWith("#") === false && trimmed.startsWith("/*") ||
      trimmed.startsWith("*")
    ) {
      // still allow #define below
    }
    if (trimmed.startsWith("//") || trimmed.startsWith("# ")) return;

    const lineNum = idx + 1;

    // #define FOO_PIN 21
    const defMatch = trimmed.match(
      /^#define\s+([A-Za-z0-9_]*(?:PIN|SDA|SCL|MOSI|MISO|SCK|CLK|CS|SS|TX|RX|LED|BTN|BUTTON|TRIG|ECHO|SERVO|DHT|NEO|ONE_WIRE)[A-Za-z0-9_]*)\s+([A-Za-z0-9_]+)/
    );
    if (defMatch) {
      pushUsage(defMatch[2], `#define ${defMatch[1]}`, lineNum, trimmed);
    }

    // pinMode(pin, OUTPUT|INPUT...)
    const pinModeMatch = trimmed.match(/pinMode\s*\(\s*([A-Za-z0-9_]+)\s*,\s*([A-Za-z0-9_]+)\s*\)/);
    if (pinModeMatch) {
      pushUsage(
        pinModeMatch[1],
        `pinMode(${pinModeMatch[2]})`,
        lineNum,
        trimmed,
        pinModeMatch[2] === "OUTPUT"
      );
    }

    // Wire.begin(sda, scl)
    const wireMatch = trimmed.match(/Wire\.begin\s*\(\s*([A-Za-z0-9_]+)\s*,\s*([A-Za-z0-9_]+)/);
    if (wireMatch) {
      pushUsage(wireMatch[1], "I2C SDA", lineNum, trimmed);
      pushUsage(wireMatch[2], "I2C SCL", lineNum, trimmed);
    }

    // SPI.begin(sck, miso, mosi, ss)
    const spiMatch = trimmed.match(
      /SPI\.begin\s*\(\s*([A-Za-z0-9_]+)\s*,\s*([A-Za-z0-9_]+)\s*,\s*([A-Za-z0-9_]+)(?:\s*,\s*([A-Za-z0-9_]+))?\s*\)/
    );
    if (spiMatch) {
      pushUsage(spiMatch[1], "SPI SCK", lineNum, trimmed);
      pushUsage(spiMatch[2], "SPI MISO", lineNum, trimmed);
      pushUsage(spiMatch[3], "SPI MOSI", lineNum, trimmed);
      if (spiMatch[4]) pushUsage(spiMatch[4], "SPI CS", lineNum, trimmed);
    }

    // MicroPython Pin(21, Pin.OUT)
    const pyPinRegex = /Pin\s*\(\s*(\d+)\s*(?:,\s*(Pin\.[A-Z_]+))?/g;
    let pyMatch: RegExpExecArray | null;
    while ((pyMatch = pyPinRegex.exec(trimmed)) !== null) {
      pushUsage(
        pyMatch[1],
        pyMatch[2] ? `MicroPython ${pyMatch[2]}` : "MicroPython Pin",
        lineNum,
        trimmed,
        pyMatch[2] === "Pin.OUT"
      );
    }
  });

  return usages;
}

export function analyzePinConflicts(
  files: Array<{ path: string; content: string }>,
  boardId?: string
): PinScanReport {
  const { boardName, mcu, byKey } = buildPinLookup(boardId);
  const allUsages: PinUsage[] = [];

  for (const file of files) {
    allUsages.push(...extractPinUsagesFromSource(file.path, file.content));
  }

  const findings: PinConflictFinding[] = [];
  const groupedByPin = new Map<string, PinUsage[]>();
  for (const u of allUsages) {
    const list = groupedByPin.get(u.pinKey) ?? [];
    list.push(u);
    groupedByPin.set(u.pinKey, list);
  }

  for (const [pinKey, usages] of groupedByPin.entries()) {
    const boardPin = byKey.get(pinKey);
    const distinctRoles = new Set(usages.map((u) => `${u.role}@${u.filePath}:${u.line}`));

    // 1. Multiple assignments on the same pin
    if (distinctRoles.size > 1) {
      // Allow same role repeated only if different roles or files
      const roleNames = new Set(usages.map((u) => u.role));
      if (roleNames.size > 1 || usages.length > 1) {
        findings.push({
          id: `dup-${pinKey}`,
          severity: "error",
          pinKey,
          title: `Pin ${boardPin?.gpio ?? pinKey} assigned multiple times`,
          detail: `Used by ${Array.from(roleNames).join(", ")}. Verify these peripherals are not colliding on the same pin.`,
          usages,
        });
      }
    }

    // 2. Board-level warnings (strapping, input-only, flash, UART0)
    if (boardPin) {
      const warnLower = (boardPin.warning ?? "").toLowerCase();
      if (
        warnLower.includes("input-only") &&
        usages.some((u) => u.isOutput)
      ) {
        findings.push({
          id: `input-only-${pinKey}`,
          severity: "error",
          pinKey,
          title: `${boardPin.gpio} is input-only`,
          detail:
            boardPin.warning ??
            "This pin cannot drive OUTPUT signals (no output driver).",
          usages,
        });
      } else if (boardPin.buses.includes("strapping")) {
        findings.push({
          id: `strapping-${pinKey}`,
          severity: "warning",
          pinKey,
          title: `${boardPin.gpio} is a boot strapping pin`,
          detail:
            boardPin.warning ??
            "External pull-ups/pull-downs on this pin may prevent flashing or booting.",
          usages,
        });
      } else if (warnLower.includes("flash") || warnLower.includes("uart0")) {
        findings.push({
          id: `hazard-${pinKey}`,
          severity: "warning",
          pinKey,
          title: `${boardPin.gpio} shares a system bus`,
          detail: boardPin.warning ?? "Shared with USB-UART or internal flash.",
          usages,
        });
      }
    }
  }

  findings.sort((a, b) => {
    const rank = { error: 0, warning: 1, info: 2 };
    return rank[a.severity] - rank[b.severity];
  });

  return {
    boardName,
    mcu,
    scannedFiles: files.length,
    totalUsages: allUsages.length,
    findings,
    usages: allUsages,
  };
}
