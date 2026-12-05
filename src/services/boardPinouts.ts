import adafruitFeatherM4 from "@/data/pinouts/adafruit-feather-m4.json";
import arduinoGigaR1 from "@/data/pinouts/arduino-giga-r1-wifi.json";
import arduinoMega from "@/data/pinouts/arduino-mega-2560.json";
import arduinoNanoEsp32 from "@/data/pinouts/arduino-nano-esp32.json";
import arduinoUno from "@/data/pinouts/arduino-uno.json";
import arduinoUnoR4Wifi from "@/data/pinouts/arduino-uno-r4-wifi.json";
import bbcMicrobitV2 from "@/data/pinouts/bbc-microbit-v2.json";
import esp32C3 from "@/data/pinouts/esp32-c3-supermini.json";
import esp32C6 from "@/data/pinouts/esp32-c6-devkit.json";
import esp32Devkit38 from "@/data/pinouts/esp32-devkit-38pin.json";
import esp32Devkit from "@/data/pinouts/esp32-devkit-v1.json";
import esp32S3 from "@/data/pinouts/esp32-s3-devkitc.json";
import picoPinout from "@/data/pinouts/raspberry-pi-pico.json";
import stm32Blackpill from "@/data/pinouts/stm32-blackpill-f411.json";
import stm32Bluepill from "@/data/pinouts/stm32-bluepill.json";
import teensy41 from "@/data/pinouts/teensy-41.json";
import xiaoEsp32c3 from "@/data/pinouts/xiao-esp32c3.json";
import xiaoEsp32s3 from "@/data/pinouts/xiao-esp32s3.json";

export interface BoardPinDef {
  pin: number;
  label: string;
  gpio: string;
  buses: string[];
  voltage: string;
  warning?: string;
}

export interface BoardPinoutDef {
  id: string;
  name: string;
  mcu: string;
  logicVoltage: string;
  leftPins: BoardPinDef[];
  rightPins: BoardPinDef[];
}

const ALL_PINOUTS: BoardPinoutDef[] = [
  esp32Devkit as BoardPinoutDef,
  esp32Devkit38 as BoardPinoutDef,
  esp32S3 as BoardPinoutDef,
  esp32C6 as BoardPinoutDef,
  esp32C3 as BoardPinoutDef,
  xiaoEsp32s3 as BoardPinoutDef,
  xiaoEsp32c3 as BoardPinoutDef,
  arduinoNanoEsp32 as BoardPinoutDef,
  picoPinout as BoardPinoutDef,
  stm32Blackpill as BoardPinoutDef,
  stm32Bluepill as BoardPinoutDef,
  teensy41 as BoardPinoutDef,
  adafruitFeatherM4 as BoardPinoutDef,
  arduinoUno as BoardPinoutDef,
  arduinoUnoR4Wifi as BoardPinoutDef,
  arduinoMega as BoardPinoutDef,
  arduinoGigaR1 as BoardPinoutDef,
  bbcMicrobitV2 as BoardPinoutDef,
];

const PIO_TO_PINOUT_ID: Record<string, string> = {
  esp32dev: "esp32-devkit-v1",
  "esp32-s3-devkitc-1": "esp32-s3-devkitc",
  "esp32-c3-devkitm-1": "esp32-c3-supermini",
  "esp32-c6-devkitc-1": "esp32-c6-devkit",
  seeed_xiao_esp32s3: "xiao-esp32s3",
  seeed_xiao_esp32c3: "xiao-esp32c3",
  arduino_nano_esp32: "arduino-nano-esp32",
  rpipico: "raspberry-pi-pico",
  rpipicow: "raspberry-pi-pico",
  rpipico2: "raspberry-pi-pico",
  rpipico2w: "raspberry-pi-pico",
  bluepill_f103c8: "stm32-bluepill",
  blackpill_f411ce: "stm32-blackpill-f411",
  teensy41: "teensy-41",
  adafruit_feather_m4: "adafruit-feather-m4",
  uno: "arduino-uno",
  uno_r4_wifi: "arduino-uno-r4-wifi",
  megaatmega2560: "arduino-mega-2560",
  giga_r1: "arduino-giga-r1-wifi",
  bbcmicrobit_v2: "bbc-microbit-v2",
};

export function resolveBoardPinout(pioBoardId?: string): BoardPinoutDef {
  if (pioBoardId) {
    const mappedId = PIO_TO_PINOUT_ID[pioBoardId] ?? pioBoardId;
    const found = ALL_PINOUTS.find((b) => b.id === mappedId);
    if (found) return found;
  }
  return esp32Devkit as BoardPinoutDef;
}

export function normalizeGpioNumber(gpioOrLabel: string): string | null {
  const upper = gpioOrLabel.toUpperCase().trim();
  const gpioMatch = upper.match(/GPIO(\d+)/);
  if (gpioMatch) return gpioMatch[1];
  const dMatch = upper.match(/^D(\d+)$/);
  if (dMatch) return dMatch[1];
  const numMatch = upper.match(/^(\d+)$/);
  if (numMatch) return numMatch[1];
  const pMatch = upper.match(/^(P[A-Z]\d+|A\d+)$/);
  if (pMatch) return pMatch[1];
  return null;
}

export interface DefaultBoardPins {
  sda: string;
  scl: string;
  mosi: string;
  miso: string;
  sck: string;
  cs: string;
  gpioA: string;
  gpioB: string;
  pwm: string;
}

export function extractDefaultBoardPins(pioBoardId?: string): DefaultBoardPins {
  const pinout = resolveBoardPinout(pioBoardId);
  const allPins = [...pinout.leftPins, ...pinout.rightPins];

  const findByHint = (hint: RegExp, bus?: string): string | null => {
    const match = allPins.find((p) => {
      const busOk = !bus || p.buses.includes(bus);
      return busOk && (hint.test(p.label) || hint.test(p.gpio));
    });
    if (!match) return null;
    return normalizeGpioNumber(match.gpio) ?? normalizeGpioNumber(match.label) ?? match.gpio;
  };

  const safeDigital = allPins
    .filter(
      (p) =>
        !p.buses.includes("power") &&
        !p.buses.includes("strapping") &&
        !p.warning?.toLowerCase().includes("input-only") &&
        !p.warning?.toLowerCase().includes("flash") &&
        normalizeGpioNumber(p.gpio) !== null
    )
    .map((p) => normalizeGpioNumber(p.gpio)!)
    .filter(Boolean);

  return {
    sda: findByHint(/\bSDA\b/i, "i2c") ?? "21",
    scl: findByHint(/\bSCL\b/i, "i2c") ?? "22",
    mosi: findByHint(/\bMOSI\b/i, "spi") ?? "23",
    miso: findByHint(/\bMISO\b/i, "spi") ?? "19",
    sck: findByHint(/\b(SCK|CLK)\b/i, "spi") ?? "18",
    cs: findByHint(/\b(CS|SS)\b/i, "spi") ?? "5",
    gpioA: safeDigital[0] ?? "4",
    gpioB: safeDigital[1] ?? "16",
    pwm: findByHint(/PWM/i) ?? safeDigital[2] ?? "13",
  };
}
