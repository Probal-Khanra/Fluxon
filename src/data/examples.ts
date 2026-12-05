import type { ProjectKind } from "@/types";

export interface BuiltinExample {
  id: string;
  title: string;
  category: "Basics" | "Connectivity" | "Power & BLE" | "MicroPython";
  kind: ProjectKind;
  framework: string;
  recommendedBoards: string[] | "all";
  defaultBoard: string;
  description: string;
  libDeps?: string[];
  code: string;
}

export const BUILTIN_EXAMPLES: BuiltinExample[] = [
  {
    id: "blink-serial",
    title: "Blink & Serial Heartbeat",
    category: "Basics",
    kind: "cpp",
    framework: "arduino",
    recommendedBoards: "all",
    defaultBoard: "esp32dev",
    description:
      "Toggles LED_BUILTIN every 500 ms and prints uptime ticks to the Serial Monitor at 115200 baud.",
    code: `#include <Arduino.h>

#ifndef LED_BUILTIN
#define LED_BUILTIN 2
#endif

static uint32_t tickCount = 0;

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.println("Fluxon Blink & Heartbeat Ready");
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(250);
  digitalWrite(LED_BUILTIN, LOW);
  delay(250);

  tickCount++;
  Serial.printf("heartbeat=%lu uptime_ms=%lu\\n",
                static_cast<unsigned long>(tickCount),
                static_cast<unsigned long>(millis()));
}
`,
  },
  {
    id: "i2c-scanner",
    title: "I2C Bus Address Scanner",
    category: "Basics",
    kind: "cpp",
    framework: "arduino",
    recommendedBoards: "all",
    defaultBoard: "esp32dev",
    description:
      "Scans I2C addresses 0x03–0x77 every 3 seconds to detect connected sensors, OLEDs, and IMUs.",
    code: `#include <Arduino.h>
#include <Wire.h>

void setup() {
  Serial.begin(115200);
  Wire.begin();
  Serial.println("\\nFluxon I2C Scanner Ready");
}

void loop() {
  byte count = 0;
  Serial.println("Scanning I2C bus...");

  for (byte addr = 1; addr < 127; addr++) {
    Wire.beginTransmission(addr);
    byte err = Wire.endTransmission();
    if (err == 0) {
      Serial.print("Found I2C device at 0x");
      if (addr < 16) Serial.print("0");
      Serial.println(addr, HEX);
      count++;
    }
  }

  if (count == 0) {
    Serial.println("No I2C devices found.");
  } else {
    Serial.printf("Scan complete: %u device(s) detected.\\n", count);
  }
  delay(3000);
}
`,
  },
  {
    id: "pwm-ledc-fade",
    title: "Smooth PWM Fade",
    category: "Basics",
    kind: "cpp",
    framework: "arduino",
    recommendedBoards: "all",
    defaultBoard: "uno",
    description:
      "Ramps an LED brightness up and down smoothly using analogWrite PWM.",
    code: `#include <Arduino.h>

#ifndef LED_BUILTIN
#define LED_BUILTIN 2
#endif

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  for (int duty = 0; duty <= 255; duty += 5) {
    analogWrite(LED_BUILTIN, duty);
    delay(15);
  }
  for (int duty = 255; duty >= 0; duty -= 5) {
    analogWrite(LED_BUILTIN, duty);
    delay(15);
  }
}
`,
  },
  {
    id: "esp32-wifi-webserver",
    title: "ESP32 Wi-Fi Status WebServer",
    category: "Connectivity",
    kind: "cpp",
    framework: "arduino",
    recommendedBoards: [
      "esp32dev",
      "esp32-s3-devkitc-1",
      "esp32-c3-devkitm-1",
      "esp32-c6-devkitc-1",
      "seeed_xiao_esp32s3",
      "seeed_xiao_esp32c3",
      "arduino_nano_esp32",
    ],
    defaultBoard: "esp32dev",
    description:
      "Starts a lightweight HTTP server on port 80 exposing JSON telemetry and uptime.",
    code: `#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>

const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";

WebServer server(80);

void handleRoot() {
  String json = "{";
  json += "\\"uptime_ms\\":" + String(millis()) + ",";
  json += "\\"free_heap\\":" + String(ESP.getFreeHeap()) + ",";
  json += "\\"rssi\\":" + String(WiFi.RSSI());
  json += "}";
  server.send(200, "application/json", json);
}

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  Serial.print("Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("HTTP server ready at http://");
  Serial.println(WiFi.localIP());

  server.on("/", handleRoot);
  server.begin();
}

void loop() {
  server.handleClient();
}
`,
  },
  {
    id: "esp-now-sender",
    title: "ESP-NOW Broadcast Sender",
    category: "Connectivity",
    kind: "cpp",
    framework: "arduino",
    recommendedBoards: [
      "esp32dev",
      "esp32-s3-devkitc-1",
      "esp32-c3-devkitm-1",
      "esp32-c6-devkitc-1",
      "seeed_xiao_esp32s3",
    ],
    defaultBoard: "esp32dev",
    description:
      "Sends low-latency peer-to-peer packets over ESP-NOW without a Wi-Fi router.",
    code: `#include <Arduino.h>
#include <WiFi.h>
#include <esp_now.h>

uint8_t broadcastAddress[] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

typedef struct TelemetryPacket {
  uint32_t seq;
  float value;
} TelemetryPacket;

TelemetryPacket packet;

void onSent(const uint8_t* mac_addr, esp_now_send_status_t status) {
  Serial.print("ESP-NOW Send Status: ");
  Serial.println(status == ESP_NOW_SEND_SUCCESS ? "OK" : "FAIL");
}

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);

  if (esp_now_init() != ESP_OK) {
    Serial.println("Error initializing ESP-NOW");
    return;
  }
  esp_now_register_send_cb(onSent);

  esp_now_peer_info_t peerInfo = {};
  memcpy(peerInfo.peer_addr, broadcastAddress, 6);
  peerInfo.channel = 0;
  peerInfo.encrypt = false;
  esp_now_add_peer(&peerInfo);
}

void loop() {
  packet.seq++;
  packet.value = 23.5f + (packet.seq % 10) * 0.1f;
  esp_now_send(broadcastAddress, reinterpret_cast<uint8_t*>(&packet), sizeof(packet));
  delay(1000);
}
`,
  },
  {
    id: "esp32-deep-sleep",
    title: "ESP32 Deep Sleep Timer",
    category: "Power & BLE",
    kind: "cpp",
    framework: "arduino",
    recommendedBoards: [
      "esp32dev",
      "esp32-s3-devkitc-1",
      "esp32-c3-devkitm-1",
      "esp32-c6-devkitc-1",
    ],
    defaultBoard: "esp32dev",
    description:
      "Increments a boot counter in RTC memory and sleeps for 10 seconds to save battery.",
    code: `#include <Arduino.h>

RTC_DATA_ATTR int bootCount = 0;
static constexpr uint64_t SLEEP_US = 10ULL * 1000000ULL;

void setup() {
  Serial.begin(115200);
  delay(200);

  bootCount++;
  Serial.printf("Boot #%d — waking up, doing quick work...\\n", bootCount);
  delay(500);

  Serial.println("Entering deep sleep for 10 seconds...");
  Serial.flush();
  esp_sleep_enable_timer_wakeup(SLEEP_US);
  esp_deep_sleep_start();
}

void loop() {}
`,
  },
  {
    id: "esp32-ble-beacon",
    title: "ESP32 BLE Advertised Name",
    category: "Power & BLE",
    kind: "cpp",
    framework: "arduino",
    recommendedBoards: [
      "esp32dev",
      "esp32-s3-devkitc-1",
      "esp32-c3-devkitm-1",
      "esp32-c6-devkitc-1",
    ],
    defaultBoard: "esp32-s3-devkitc-1",
    description:
      "Initializes a BLE GATT server advertising 'Fluxon-Node' for mobile scanner apps.",
    code: `#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>

void setup() {
  Serial.begin(115200);
  BLEDevice::init("Fluxon-Node");

  BLEServer* server = BLEDevice::createServer();
  BLEService* service = server->createService("4fafc201-1fb5-459e-8fcc-c5c9c331914b");
  BLECharacteristic* characteristic = service->createCharacteristic(
      "beb5483e-36e1-4688-b7f5-ea07361b26a8",
      BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  characteristic->setValue("Fluxon BLE Ready");
  service->start();

  BLEAdvertising* advertising = BLEDevice::getAdvertising();
  advertising->addServiceUUID(service->getUUID());
  advertising->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("BLE advertising started as Fluxon-Node");
}

void loop() {
  delay(2000);
}
`,
  },
  {
    id: "mpy-blink",
    title: "MicroPython Blink & REPL",
    category: "MicroPython",
    kind: "micropython",
    framework: "micropython",
    recommendedBoards: "all",
    defaultBoard: "rpipico",
    description:
      "Blinks the onboard LED and prints loop iterations over USB serial.",
    code: `from machine import Pin
import time

led = Pin("LED", Pin.OUT) if hasattr(Pin, "board") else Pin(2, Pin.OUT)
count = 0

print("Fluxon MicroPython Blink Ready")
while True:
    led.value(1)
    time.sleep(0.25)
    led.value(0)
    time.sleep(0.25)
    count += 1
    print(f"tick={count}")
`,
  },
  {
    id: "mpy-i2c-scan",
    title: "MicroPython I2C Bus Scanner",
    category: "MicroPython",
    kind: "micropython",
    framework: "micropython",
    recommendedBoards: "all",
    defaultBoard: "esp32dev",
    description:
      "Scans hardware I2C bus 0 and prints detected 7-bit hex addresses.",
    code: `from machine import I2C, Pin
import time

i2c = I2C(0, scl=Pin(22), sda=Pin(21), freq=400000)

while True:
    devices = i2c.scan()
    if devices:
        print("I2C devices:", [hex(d) for d in devices])
    else:
        print("No I2C devices found")
    time.sleep(3)
`,
  },
  {
    id: "mpy-wifi-telemetry",
    title: "MicroPython Wi-Fi Telemetry",
    category: "MicroPython",
    kind: "micropython",
    framework: "micropython",
    recommendedBoards: ["esp32dev", "esp32-s3-devkitc-1", "rpipicow"],
    defaultBoard: "esp32dev",
    description:
      "Connects to Wi-Fi in station mode and prints IP configuration plus periodic telemetry.",
    code: `import network
import time

SSID = "YOUR_WIFI_SSID"
PASSWORD = "YOUR_WIFI_PASSWORD"

wlan = network.WLAN(network.STA_IF)
wlan.active(True)
wlan.connect(SSID, PASSWORD)

print("Connecting to Wi-Fi...")
while not wlan.isconnected():
    time.sleep(0.5)

print("Connected:", wlan.ifconfig())
while True:
    print("rssi=", wlan.status("rssi"))
    time.sleep(2)
`,
  },
];
