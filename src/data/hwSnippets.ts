export interface HardwareSnippet {
  id: string;
  title: string;
  language: "cpp" | "python";
  description: string;
  code: string;
}

export const HW_SNIPPETS: HardwareSnippet[] = [
  {
    id: "i2c-scanner",
    title: "I2C Bus Scanner",
    language: "cpp",
    description: "Scan 7-bit I2C addresses (0x01–0x7E) on Wire",
    code: `#include <Wire.h>

void scanI2C() {
    Serial.println("Scanning I2C bus...");
    uint8_t count = 0;
    for (uint8_t addr = 1; addr < 127; addr++) {
        Wire.beginTransmission(addr);
        if (Wire.endTransmission() == 0) {
            Serial.printf("Found I2C device at 0x%02X\\n", addr);
            count++;
        }
    }
    Serial.printf("Scan complete: %u device(s) found.\\n", count);
}
`,
  },
  {
    id: "millis-timer",
    title: "Non-Blocking millis() Timer",
    language: "cpp",
    description: "Overflow-safe periodic interval without delay()",
    code: `static unsigned long lastTickMs = 0;
constexpr unsigned long INTERVAL_MS = 1000;

void handlePeriodicTask() {
    unsigned long now = millis();
    if (now - lastTickMs >= INTERVAL_MS) {
        lastTickMs = now;
        // TODO: periodic work
    }
}
`,
  },
  {
    id: "esp32-wifi-reconnect",
    title: "ESP32 Wi-Fi Auto-Reconnect",
    language: "cpp",
    description: "Station connect helper with non-blocking reconnect check",
    code: `#include <WiFi.h>

const char* WIFI_SSID = "YOUR_SSID";
const char* WIFI_PASS = "YOUR_PASSWORD";

void ensureWiFiConnected() {
    if (WiFi.status() == WL_CONNECTED) return;
    static unsigned long lastAttempt = 0;
    if (millis() - lastAttempt < 5000) return;
    lastAttempt = millis();
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASS);
}
`,
  },
  {
    id: "esp-now-send",
    title: "ESP-NOW Peer Init & Send",
    language: "cpp",
    description: "Initialize ESP-NOW, register broadcast peer, and send struct",
    code: `#include <WiFi.h>
#include <esp_now.h>

uint8_t peerMac[] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

void initEspNow() {
    WiFi.mode(WIFI_STA);
    if (esp_now_init() != ESP_OK) {
        Serial.println("ESP-NOW init failed");
        return;
    }
    esp_now_peer_info_t peer = {};
    memcpy(peer.peer_addr, peerMac, 6);
    peer.channel = 0;
    peer.encrypt = false;
    esp_now_add_peer(&peer);
}
`,
  },
  {
    id: "esp32-deep-sleep",
    title: "ESP32 Deep Sleep Timer Wakeup",
    language: "cpp",
    description: "Configure RTC timer wakeup and enter deep sleep",
    code: `#include <esp_sleep.h>

void enterDeepSleepSeconds(uint64_t seconds) {
    esp_sleep_enable_timer_wakeup(seconds * 1000000ULL);
    Serial.printf("Entering deep sleep for %llu s...\\n", seconds);
    Serial.flush();
    esp_deep_sleep_start();
}
`,
  },
  {
    id: "mpy-i2c-irq",
    title: "MicroPython I2C Scan & Pin IRQ",
    language: "python",
    description: "Scan I2C bus and attach a falling-edge GPIO interrupt",
    code: `from machine import Pin, I2C

i2c = I2C(0, scl=Pin(22), sda=Pin(21), freq=400000)
print("I2C devices:", [hex(a) for a in i2c.scan()])

def on_button_irq(pin):
    print("IRQ triggered on", pin)

btn = Pin(0, Pin.IN, Pin.PULL_UP)
btn.irq(trigger=Pin.IRQ_FALLING, handler=on_button_irq)
`,
  },
];
