import type { DefaultBoardPins } from "@/services/boardPinouts";
import type { ProjectKind } from "@/types";

export interface SensorParam {
  key: string;
  label: string;
  boardDefault?: keyof DefaultBoardPins;
  literalDefault?: string;
}

export interface SensorRecipe {
  id: string;
  name: string;
  category: "Environmental" | "Display" | "Motion & Distance" | "Actuators & Input";
  bus: "I2C" | "GPIO" | "1-Wire" | "PWM";
  description: string;
  libDep?: string;
  params: SensorParam[];
  generate: (kind: ProjectKind, vals: Record<string, string>) => string;
}

export const SENSOR_RECIPES: SensorRecipe[] = [
  {
    id: "bme280",
    name: "BME280 Temp / Humidity / Pressure",
    category: "Environmental",
    bus: "I2C",
    description: "Precision Bosch I2C weather sensor (0x76 or 0x77).",
    libDep: "adafruit/Adafruit BME280 Library",
    params: [
      { key: "sda", label: "SDA Pin", boardDefault: "sda" },
      { key: "scl", label: "SCL Pin", boardDefault: "scl" },
      { key: "addr", label: "I2C Address", literalDefault: "0x76" },
    ],
    generate: (kind, v) =>
      kind === "micropython"
        ? `from machine import I2C, Pin
import time

i2c = I2C(0, scl=Pin(${v.scl}), sda=Pin(${v.sda}), freq=400000)
# Requires a bme280.py driver on the board
import bme280
sensor = bme280.BME280(i2c=i2c, address=${v.addr})

while True:
    print("BME280:", sensor.values)
    time.sleep(2)
`
        : `#include <Wire.h>
#include <Adafruit_BME280.h>

#define BME_SDA ${v.sda}
#define BME_SCL ${v.scl}

Adafruit_BME280 bme;

void setupBme280() {
  Wire.begin(BME_SDA, BME_SCL);
  if (!bme.begin(${v.addr}, &Wire)) {
    Serial.println("BME280 not found! Check wiring/address.");
  }
}

void readBme280() {
  Serial.printf("Temp=%.2fC Hum=%.2f%% Pres=%.2fhPa\\n",
                bme.readTemperature(),
                bme.readHumidity(),
                bme.readPressure() / 100.0F);
}
`,
  },
  {
    id: "ssd1306",
    name: "SSD1306 128x64 OLED Display",
    category: "Display",
    bus: "I2C",
    description: "Monochrome 128x64 I2C OLED display driver.",
    libDep: "adafruit/Adafruit SSD1306",
    params: [
      { key: "sda", label: "SDA Pin", boardDefault: "sda" },
      { key: "scl", label: "SCL Pin", boardDefault: "scl" },
      { key: "addr", label: "I2C Address", literalDefault: "0x3C" },
    ],
    generate: (kind, v) =>
      kind === "micropython"
        ? `from machine import I2C, Pin
import ssd1306

i2c = I2C(0, scl=Pin(${v.scl}), sda=Pin(${v.sda}), freq=400000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c, addr=${v.addr})
oled.fill(0)
oled.text("Fluxon Ready", 0, 0)
oled.show()
`
        : `#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define OLED_SDA ${v.sda}
#define OLED_SCL ${v.scl}

Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setupOled() {
  Wire.begin(OLED_SDA, OLED_SCL);
  if (!display.begin(SSD1306_SWITCHCAPVCC, ${v.addr})) {
    Serial.println("SSD1306 allocation failed");
    return;
  }
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 0);
  display.println("Fluxon OLED Ready");
  display.display();
}
`,
  },
  {
    id: "mpu6050",
    name: "MPU6050 6-Axis IMU",
    category: "Motion & Distance",
    bus: "I2C",
    description: "3-axis accelerometer and 3-axis gyroscope over I2C.",
    libDep: "adafruit/Adafruit MPU6050",
    params: [
      { key: "sda", label: "SDA Pin", boardDefault: "sda" },
      { key: "scl", label: "SCL Pin", boardDefault: "scl" },
    ],
    generate: (kind, v) =>
      kind === "micropython"
        ? `from machine import I2C, Pin
import time

i2c = I2C(0, scl=Pin(${v.scl}), sda=Pin(${v.sda}), freq=400000)
MPU_ADDR = 0x68
i2c.writeto_mem(MPU_ADDR, 0x6B, b"\\x00")  # Wake up MPU6050

while True:
    raw = i2c.readfrom_mem(MPU_ADDR, 0x3B, 6)
    print("MPU6050 accel bytes:", raw.hex())
    time.sleep(0.2)
`
        : `#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>

#define MPU_SDA ${v.sda}
#define MPU_SCL ${v.scl}

Adafruit_MPU6050 mpu;

void setupMpu6050() {
  Wire.begin(MPU_SDA, MPU_SCL);
  if (!mpu.begin()) {
    Serial.println("Failed to find MPU6050 chip");
  }
}

void readMpu6050() {
  sensors_event_t a, g, temp;
  mpu.getEvent(&a, &g, &temp);
  Serial.printf("ax=%.2f ay=%.2f az=%.2f\\n",
                a.acceleration.x, a.acceleration.y, a.acceleration.z);
}
`,
  },
  {
    id: "dht22",
    name: "DHT22 / DHT11 Temp & Humidity",
    category: "Environmental",
    bus: "GPIO",
    description: "Single-wire digital temperature and humidity sensor.",
    libDep: "adafruit/DHT sensor library",
    params: [
      { key: "pin", label: "Data Pin", boardDefault: "gpioA" },
      { key: "type", label: "Sensor Type (DHT22/DHT11)", literalDefault: "DHT22" },
    ],
    generate: (kind, v) =>
      kind === "micropython"
        ? `import dht
from machine import Pin
import time

sensor = dht.${v.type}(Pin(${v.pin}))

while True:
    sensor.measure()
    print(f"Temp={sensor.temperature()}C Hum={sensor.humidity()}%")
    time.sleep(2)
`
        : `#include <DHT.h>

#define DHT_PIN ${v.pin}
#define DHT_TYPE ${v.type}

DHT dht(DHT_PIN, DHT_TYPE);

void setupDht() {
  dht.begin();
}

void readDht() {
  float h = dht.readHumidity();
  float t = dht.readTemperature();
  if (!isnan(h) && !isnan(t)) {
    Serial.printf("Temp=%.1fC Hum=%.1f%%\\n", t, h);
  }
}
`,
  },
  {
    id: "hcsr04",
    name: "HC-SR04 Ultrasonic Distance",
    category: "Motion & Distance",
    bus: "GPIO",
    description: "Non-contact ultrasonic distance measurement (2 cm – 400 cm).",
    params: [
      { key: "trig", label: "TRIG Pin", boardDefault: "gpioA" },
      { key: "echo", label: "ECHO Pin", boardDefault: "gpioB" },
    ],
    generate: (kind, v) =>
      kind === "micropython"
        ? `from machine import Pin, time_pulse_us
import time

trig = Pin(${v.trig}, Pin.OUT)
echo = Pin(${v.echo}, Pin.IN)

def read_distance_cm():
    trig.value(0)
    time.sleep_us(2)
    trig.value(1)
    time.sleep_us(10)
    trig.value(0)
    dur = time_pulse_us(echo, 1, 30000)
    return (dur * 0.0343) / 2.0 if dur > 0 else -1.0
`
        : `#define TRIG_PIN ${v.trig}
#define ECHO_PIN ${v.echo}

void setupUltrasonic() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
}

float readDistanceCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  long us = pulseIn(ECHO_PIN, HIGH, 30000);
  return us > 0 ? (us * 0.0343f) / 2.0f : -1.0f;
}
`,
  },
  {
    id: "ws2812b",
    name: "WS2812B NeoPixel RGB Strip",
    category: "Actuators & Input",
    bus: "GPIO",
    description: "Addressable RGB LED strip or ring.",
    libDep: "adafruit/Adafruit NeoPixel",
    params: [
      { key: "pin", label: "Data Pin", boardDefault: "gpioA" },
      { key: "count", label: "LED Count", literalDefault: "8" },
    ],
    generate: (kind, v) =>
      kind === "micropython"
        ? `import neopixel
from machine import Pin

np = neopixel.NeoPixel(Pin(${v.pin}), ${v.count})
for i in range(${v.count}):
    np[i] = (0, 32, 64)
np.write()
`
        : `#include <Adafruit_NeoPixel.h>

#define NEO_PIN ${v.pin}
#define NEO_COUNT ${v.count}

Adafruit_NeoPixel strip(NEO_COUNT, NEO_PIN, NEO_GRB + NEO_KHZ800);

void setupNeoPixel() {
  strip.begin();
  strip.setBrightness(40);
  strip.fill(strip.Color(0, 180, 255));
  strip.show();
}
`,
  },
  {
    id: "ds18b20",
    name: "DS18B20 1-Wire Temperature",
    category: "Environmental",
    bus: "1-Wire",
    description: "Waterproof digital temperature probe (needs 4.7k pull-up).",
    libDep: "milesburton/DallasTemperature",
    params: [{ key: "pin", label: "1-Wire Pin", boardDefault: "gpioA" }],
    generate: (kind, v) =>
      kind === "micropython"
        ? `import onewire, ds18x20
from machine import Pin
import time

ow = onewire.OneWire(Pin(${v.pin}))
ds = ds18x20.DS18X20(ow)
roms = ds.scan()

while True:
    ds.convert_temp()
    time.sleep_ms(750)
    for rom in roms:
        print("DS18B20:", ds.read_temp(rom))
`
        : `#include <OneWire.h>
#include <DallasTemperature.h>

#define ONE_WIRE_PIN ${v.pin}

OneWire oneWire(ONE_WIRE_PIN);
DallasTemperature sensors(&oneWire);

void setupDs18b20() {
  sensors.begin();
}

void readDs18b20() {
  sensors.requestTemperatures();
  Serial.printf("DS18B20=%.2fC\\n", sensors.getTempCByIndex(0));
}
`,
  },
  {
    id: "bh1750",
    name: "BH1750 Ambient Light Sensor",
    category: "Environmental",
    bus: "I2C",
    description: "Digital 16-bit ambient lux light meter over I2C.",
    libDep: "claws/BH1750",
    params: [
      { key: "sda", label: "SDA Pin", boardDefault: "sda" },
      { key: "scl", label: "SCL Pin", boardDefault: "scl" },
    ],
    generate: (kind, v) =>
      kind === "micropython"
        ? `from machine import I2C, Pin
import time

i2c = I2C(0, scl=Pin(${v.scl}), sda=Pin(${v.sda}), freq=400000)
i2c.writeto(0x23, b"\\x10")  # Continuous high-res mode
time.sleep_ms(180)
raw = i2c.readfrom(0x23, 2)
lux = int.from_bytes(raw, "big") / 1.2
print(f"Lux={lux:.1f}")
`
        : `#include <Wire.h>
#include <BH1750.h>

#define BH_SDA ${v.sda}
#define BH_SCL ${v.scl}

BH1750 lightMeter;

void setupBh1750() {
  Wire.begin(BH_SDA, BH_SCL);
  lightMeter.begin();
}

void readBh1750() {
  Serial.printf("Lux=%.1f\\n", lightMeter.readLightLevel());
}
`,
  },
  {
    id: "ina219",
    name: "INA219 Current & Power Monitor",
    category: "Environmental",
    bus: "I2C",
    description: "High-side DC bus voltage, current, and power sensor.",
    libDep: "adafruit/Adafruit INA219",
    params: [
      { key: "sda", label: "SDA Pin", boardDefault: "sda" },
      { key: "scl", label: "SCL Pin", boardDefault: "scl" },
    ],
    generate: (kind, v) =>
      kind === "micropython"
        ? `from machine import I2C, Pin

i2c = I2C(0, scl=Pin(${v.scl}), sda=Pin(${v.sda}), freq=400000)
print("INA219 detected:", hex(0x40) in [hex(a) for a in i2c.scan()])
`
        : `#include <Wire.h>
#include <Adafruit_INA219.h>

#define INA_SDA ${v.sda}
#define INA_SCL ${v.scl}

Adafruit_INA219 ina219;

void setupIna219() {
  Wire.begin(INA_SDA, INA_SCL);
  if (!ina219.begin()) {
    Serial.println("INA219 not found");
  }
}

void readIna219() {
  Serial.printf("Bus=%.2fV Current=%.1fmA Power=%.1fmW\\n",
                ina219.getBusVoltage_V(),
                ina219.getCurrent_mA(),
                ina219.getPower_mW());
}
`,
  },
  {
    id: "vl53l0x",
    name: "VL53L0X Laser Time-of-Flight",
    category: "Motion & Distance",
    bus: "I2C",
    description: "Millimeter-accurate laser ranging up to 2 meters.",
    libDep: "adafruit/Adafruit_VL53L0X",
    params: [
      { key: "sda", label: "SDA Pin", boardDefault: "sda" },
      { key: "scl", label: "SCL Pin", boardDefault: "scl" },
    ],
    generate: (kind, v) =>
      kind === "micropython"
        ? `from machine import I2C, Pin

i2c = I2C(0, scl=Pin(${v.scl}), sda=Pin(${v.sda}), freq=400000)
print("VL53L0X at 0x29:", 0x29 in i2c.scan())
`
        : `#include <Wire.h>
#include <Adafruit_VL53L0X.h>

#define TOF_SDA ${v.sda}
#define TOF_SCL ${v.scl}

Adafruit_VL53L0X lox;

void setupVl53l0x() {
  Wire.begin(TOF_SDA, TOF_SCL);
  if (!lox.begin()) {
    Serial.println("Failed to boot VL53L0X");
  }
}

void readVl53l0x() {
  VL53L0X_RangingMeasurementData_t measure;
  lox.rangingTest(&measure, false);
  if (measure.RangeStatus != 4) {
    Serial.printf("Distance=%umm\\n", measure.RangeMilliMeter);
  }
}
`,
  },
  {
    id: "servo-pwm",
    name: "Hobby Servo Motor (PWM)",
    category: "Actuators & Input",
    bus: "PWM",
    description: "50 Hz PWM servo position control (0–180 degrees).",
    libDep: "madhephaestus/ESP32Servo",
    params: [{ key: "pin", label: "PWM Signal Pin", boardDefault: "pwm" }],
    generate: (kind, v) =>
      kind === "micropython"
        ? `from machine import PWM, Pin

servo = PWM(Pin(${v.pin}), freq=50)

def set_servo_angle(deg: int):
    duty = int(1638 + (deg / 180.0) * (8192 - 1638))
    servo.duty_u16(duty)
`
        : `#include <ESP32Servo.h>

#define SERVO_PIN ${v.pin}

Servo myServo;

void setupServo() {
  myServo.attach(SERVO_PIN);
  myServo.write(90);
}
`,
  },
  {
    id: "rotary-encoder",
    name: "Quadrature Rotary Encoder",
    category: "Actuators & Input",
    bus: "GPIO",
    description: "CLK/DT/SW rotary knob with debounce-ready GPIO reads.",
    params: [
      { key: "clk", label: "CLK (A) Pin", boardDefault: "gpioA" },
      { key: "dt", label: "DT (B) Pin", boardDefault: "gpioB" },
      { key: "sw", label: "SW (Button) Pin", boardDefault: "pwm" },
    ],
    generate: (kind, v) =>
      kind === "micropython"
        ? `from machine import Pin

enc_clk = Pin(${v.clk}, Pin.IN, Pin.PULL_UP)
enc_dt = Pin(${v.dt}, Pin.IN, Pin.PULL_UP)
enc_sw = Pin(${v.sw}, Pin.IN, Pin.PULL_UP)
`
        : `#define ENC_CLK ${v.clk}
#define ENC_DT ${v.dt}
#define ENC_SW ${v.sw}

int lastClkState = HIGH;
int encoderPos = 0;

void setupEncoder() {
  pinMode(ENC_CLK, INPUT_PULLUP);
  pinMode(ENC_DT, INPUT_PULLUP);
  pinMode(ENC_SW, INPUT_PULLUP);
  lastClkState = digitalRead(ENC_CLK);
}

void pollEncoder() {
  int clk = digitalRead(ENC_CLK);
  if (clk != lastClkState && clk == LOW) {
    encoderPos += (digitalRead(ENC_DT) != clk) ? 1 : -1;
    Serial.printf("encoder=%d\\n", encoderPos);
  }
  lastClkState = clk;
}
`,
  },
];
