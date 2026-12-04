export interface MpyStubItem {
  label: string;
  insertText: string;
  detail: string;
  documentation: string;
  kind: "module" | "class" | "function" | "constant";
}

export const MPY_MODULE_STUBS: Record<string, MpyStubItem[]> = {
  machine: [
    {
      label: "Pin",
      insertText: "Pin(${1:id}, ${2:Pin.OUT})",
      detail: "class machine.Pin(id, mode=-1, pull=-1, value=None)",
      documentation: "Control I/O pins (GPIO). Modes: Pin.IN, Pin.OUT, Pin.OPEN_DRAIN. Pulls: Pin.PULL_UP, Pin.PULL_DOWN.",
      kind: "class",
    },
    {
      label: "I2C",
      insertText: "I2C(${1:0}, scl=Pin(${2:22}), sda=Pin(${3:21}), freq=${4:400000})",
      detail: "class machine.I2C(id, *, scl, sda, freq=400000)",
      documentation: "Two-wire I2C bus protocol. Methods: scan(), writeto(addr, buf), readfrom(addr, nbytes), readfrom_mem(), writeto_mem().",
      kind: "class",
    },
    {
      label: "SPI",
      insertText: "SPI(${1:1}, baudrate=${2:1000000}, sck=Pin(${3:18}), mosi=Pin(${4:23}), miso=Pin(${5:19}))",
      detail: "class machine.SPI(id, baudrate=1000000, polarity=0, phase=0, sck=None, mosi=None, miso=None)",
      documentation: "Serial Peripheral Interface bus. Methods: write(buf), read(nbytes), write_readinto(wbuf, rbuf).",
      kind: "class",
    },
    {
      label: "PWM",
      insertText: "PWM(Pin(${1:2}), freq=${2:1000}, duty_u16=${3:32768})",
      detail: "class machine.PWM(dest, *, freq, duty_u16, duty_ns)",
      documentation: "Pulse width modulation output. Methods: freq([value]), duty([value]), duty_u16([value]), deinit().",
      kind: "class",
    },
    {
      label: "ADC",
      insertText: "ADC(Pin(${1:34}))",
      detail: "class machine.ADC(id, *, atten=ADC.ATTN_0DB)",
      documentation: "Analog-to-Digital Converter. Methods: read(), read_u16(), read_uv(), atten(ADC.ATTN_11DB).",
      kind: "class",
    },
    {
      label: "reset",
      insertText: "reset()",
      detail: "machine.reset()",
      documentation: "Hard-resets the device in a manner similar to pushing the external RESET button.",
      kind: "function",
    },
    {
      label: "deepsleep",
      insertText: "deepsleep(${1:time_ms})",
      detail: "machine.deepsleep([time_ms])",
      documentation: "Stops execution and attempts to enter deep sleep for time_ms milliseconds.",
      kind: "function",
    },
    {
      label: "freq",
      insertText: "freq()",
      detail: "machine.freq([hz])",
      documentation: "Returns or sets the CPU frequency in hertz.",
      kind: "function",
    },
  ],
  network: [
    {
      label: "WLAN",
      insertText: "WLAN(network.STA_IF)",
      detail: "class network.WLAN(interface_id)",
      documentation: "Wi-Fi interface (network.STA_IF or network.AP_IF). Methods: active(True), connect(ssid, key), isconnected(), ifconfig().",
      kind: "class",
    },
    {
      label: "STA_IF",
      insertText: "STA_IF",
      detail: "network.STA_IF",
      documentation: "Station (client) Wi-Fi interface constant.",
      kind: "constant",
    },
    {
      label: "AP_IF",
      insertText: "AP_IF",
      detail: "network.AP_IF",
      documentation: "Access Point Wi-Fi interface constant.",
      kind: "constant",
    },
  ],
  time: [
    {
      label: "sleep",
      insertText: "sleep(${1:1})",
      detail: "time.sleep(seconds)",
      documentation: "Sleep for the given number of seconds (can be float).",
      kind: "function",
    },
    {
      label: "sleep_ms",
      insertText: "sleep_ms(${1:100})",
      detail: "time.sleep_ms(ms)",
      documentation: "Delay for given number of milliseconds (should be positive or 0).",
      kind: "function",
    },
    {
      label: "sleep_us",
      insertText: "sleep_us(${1:100})",
      detail: "time.sleep_us(us)",
      documentation: "Delay for given number of microseconds.",
      kind: "function",
    },
    {
      label: "ticks_ms",
      insertText: "ticks_ms()",
      detail: "time.ticks_ms() -> int",
      documentation: "Returns an increasing millisecond counter with an arbitrary reference point.",
      kind: "function",
    },
    {
      label: "ticks_diff",
      insertText: "ticks_diff(${1:ticks1}, ${2:ticks2})",
      detail: "time.ticks_diff(ticks1, ticks2) -> int",
      documentation: "Measure ticks difference between values returned from ticks_ms() or ticks_us().",
      kind: "function",
    },
  ],
  esp: [
    {
      label: "flash_size",
      insertText: "flash_size()",
      detail: "esp.flash_size() -> int",
      documentation: "Read the total size of the flash memory in bytes.",
      kind: "function",
    },
    {
      label: "osdebug",
      insertText: "osdebug(None)",
      detail: "esp.osdebug(uart_no)",
      documentation: "Change the level of OS vendor debug messages (None disables).",
      kind: "function",
    },
  ],
  esp32: [
    {
      label: "raw_temperature",
      insertText: "raw_temperature()",
      detail: "esp32.raw_temperature() -> int",
      documentation: "Read the raw value of the internal temperature sensor (in Fahrenheit).",
      kind: "function",
    },
    {
      label: "hall_sensor",
      insertText: "hall_sensor()",
      detail: "esp32.hall_sensor() -> int",
      documentation: "Read the raw value of the internal Hall sensor.",
      kind: "function",
    },
    {
      label: "wake_on_ext0",
      insertText: "wake_on_ext0(pin=${1:pin}, level=${2:esp32.WAKEUP_ANY_HIGH})",
      detail: "esp32.wake_on_ext0(pin, level)",
      documentation: "Configure how EXT0 wakes the device from sleep.",
      kind: "function",
    },
  ],
  neopixel: [
    {
      label: "NeoPixel",
      insertText: "NeoPixel(Pin(${1:48}), ${2:1})",
      detail: "class neopixel.NeoPixel(pin, n, bpp=3, timing=1)",
      documentation: "Control WS2812/NeoPixel RGB LEDs. Set pixels via np[i] = (r, g, b) then call np.write().",
      kind: "class",
    },
  ],
};

export const MPY_TOP_MODULES: MpyStubItem[] = [
  { label: "machine", insertText: "machine", detail: "module machine", documentation: "Hardware peripheral access (Pin, I2C, SPI, PWM, ADC, UART).", kind: "module" },
  { label: "network", insertText: "network", detail: "module network", documentation: "Network configuration (WLAN Wi-Fi).", kind: "module" },
  { label: "time", insertText: "time", detail: "module time", documentation: "Time and sleep functions (sleep_ms, ticks_ms, ticks_diff).", kind: "module" },
  { label: "esp", insertText: "esp", detail: "module esp", documentation: "ESP-specific flash and debug utilities.", kind: "module" },
  { label: "esp32", insertText: "esp32", detail: "module esp32", documentation: "ESP32-specific sleep wakeups, Hall sensor, and NVS.", kind: "module" },
  { label: "neopixel", insertText: "neopixel", detail: "module neopixel", documentation: "WS2812 / NeoPixel addressable LED driver.", kind: "module" },
];
