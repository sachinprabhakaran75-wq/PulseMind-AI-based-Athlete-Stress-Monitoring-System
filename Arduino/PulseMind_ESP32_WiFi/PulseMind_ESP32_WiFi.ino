
#include <WiFi.h>
#include <WebServer.h>
#include <Wire.h>

// ---------- Wi-Fi credentials ----------
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

// ---------- Sensor pins ----------
#define ECG_PIN 34
#define LO_PLUS_PIN 32
#define LO_MINUS_PIN 33

#define I2C_SDA 21
#define I2C_SCL 22

// ---------- MPU6050 registers ----------
#define MPU6050_ADDR       0x68
#define MPU6050_WHO_AM_I   0x75
#define MPU6050_PWR_MGMT_1 0x6B
#define MPU6050_ACCEL_XOUT 0x3B

WebServer server(80);

bool mpuReady = false;
uint8_t whoAmI = 0x00;

int16_t accX = 0, accY = 0, accZ = 0;
int16_t gyroX = 0, gyroY = 0, gyroZ = 0;

unsigned long lastMpuRead = 0;

// ---------- MPU6050 helpers ----------
bool writeMPURegister(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(MPU6050_ADDR);
  Wire.write(reg);
  Wire.write(value);
  return Wire.endTransmission() == 0;
}

bool readMPURegisters(uint8_t reg, uint8_t* buffer,
                      uint8_t length) {
  Wire.beginTransmission(MPU6050_ADDR);
  Wire.write(reg);

  if (Wire.endTransmission(false) != 0) {
    return false;
  }

  uint8_t received =
      Wire.requestFrom((uint8_t)MPU6050_ADDR, length, (uint8_t)true);

  if (received != length) {
    return false;
  }

  for (uint8_t i = 0; i < length; i++) {
    buffer[i] = Wire.read();
  }

  return true;
}

bool initializeMPU6050() {
  uint8_t id = 0;

  if (!readMPURegisters(MPU6050_WHO_AM_I, &id, 1)) {
    return false;
  }

  whoAmI = id;

  // Standard MPU6050 normally reports 0x68.
  if (whoAmI != 0x68) {
    return false;
  }

  // Wake the sensor from sleep.
  if (!writeMPURegister(MPU6050_PWR_MGMT_1, 0x00)) {
    return false;
  }

  delay(100);
  return true;
}

void readMPU6050() {
  uint8_t raw[14];

  if (!readMPURegisters(MPU6050_ACCEL_XOUT, raw, 14)) {
    mpuReady = false;
    return;
  }

  accX  = (int16_t)((raw[0] << 8) | raw[1]);
  accY  = (int16_t)((raw[2] << 8) | raw[3]);
  accZ  = (int16_t)((raw[4] << 8) | raw[5]);

  // Bytes 6 and 7 are the temperature measurement.
  gyroX = (int16_t)((raw[8]  << 8) | raw[9]);
  gyroY = (int16_t)((raw[10] << 8) | raw[11]);
  gyroZ = (int16_t)((raw[12] << 8) | raw[13]);

  mpuReady = true;
}

// ---------- HTTP endpoints ----------
void handleRoot() {
  server.send(
    200,
    "text/plain",
    "PulseMind ESP32 sensor server is running. "
    "Open /sensors for JSON sensor data."
  );
}

void handleSensors() {
  // Refresh motion data before responding.
  readMPU6050();

  int ecgRaw = analogRead(ECG_PIN);
  bool leadOff =
      (digitalRead(LO_PLUS_PIN) == HIGH) ||
      (digitalRead(LO_MINUS_PIN) == HIGH);

  char json[400];

  snprintf(
    json,
    sizeof(json),
    "{"
      "\"ecg_raw\":%d,"
      "\"lead_off\":%s,"
      "\"mpu_ready\":%s,"
      "\"who_am_i\":%u,"
      "\"acc_x_raw\":%d,"
      "\"acc_y_raw\":%d,"
      "\"acc_z_raw\":%d,"
      "\"gyro_x_raw\":%d,"
      "\"gyro_y_raw\":%d,"
      "\"gyro_z_raw\":%d"
    "}",
    ecgRaw,
    leadOff ? "true" : "false",
    mpuReady ? "true" : "false",
    whoAmI,
    accX, accY, accZ,
    gyroX, gyroY, gyroZ
  );

  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.send(200, "application/json", json);
}

void handleNotFound() {
  server.send(404, "text/plain", "Endpoint not found");
}

// ---------- Setup ----------
void setup() {
  Serial.begin(115200);
  delay(500);

  pinMode(LO_PLUS_PIN, INPUT);
  pinMode(LO_MINUS_PIN, INPUT);
  analogReadResolution(12);

  Wire.begin(I2C_SDA, I2C_SCL);

  Serial.println();
  Serial.println("PulseMind ESP32 Sensor Server");

  mpuReady = initializeMPU6050();

  Serial.print("MPU6050 detected: ");
  Serial.println(mpuReady ? "YES" : "NO");

  Serial.print("WHO_AM_I: 0x");
  Serial.println(whoAmI, HEX);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  Serial.print("Connecting to Wi-Fi");

  unsigned long startTime = millis();

  while (WiFi.status() != WL_CONNECTED &&
         millis() - startTime < 20000) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("Wi-Fi connection failed.");
    Serial.println("Check hotspot name and password, then reset.");
    return;
  }

  Serial.print("Connected. IP address: ");
  Serial.println(WiFi.localIP());

  server.on("/", HTTP_GET, handleRoot);
  server.on("/sensors", HTTP_GET, handleSensors);
  server.onNotFound(handleNotFound);

  server.begin();
  Serial.println("Web server started on port 80.");
  Serial.println("Open http://ESP32_IP/sensors");
}

// ---------- Main loop ----------
void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    delay(10);
    return;
  }

  server.handleClient();

  // Refresh MPU6050 readings periodically.
  if (millis() - lastMpuRead >= 100) {
    lastMpuRead = millis();
    readMPU6050();
  }

  delay(1);
}
