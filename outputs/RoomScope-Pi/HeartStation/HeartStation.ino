#include "heart.h"
#ifndef ROOMSCOPE_HEART_RX
#define ROOMSCOPE_HEART_RX 16
#define ROOMSCOPE_HEART_TX 17
#endif
#ifdef ROOMSCOPE_WIFI_C
#include <WiFi.h>
#include <WiFiUdp.h>
#include "RoomScopeCredentials.h"

static WiFiUDP telemetry;
static void sendWireless(const char *frame, size_t length){
  if(WiFi.status()==WL_CONNECTED && telemetry.beginPacket(WiFi.gatewayIP(),42110)){
    telemetry.write((const uint8_t *)frame,length);
    telemetry.endPacket();
  }
}
#endif

void setup(){
  Serial.begin(115200);
  beginHeartStation(ROOMSCOPE_HEART_RX,ROOMSCOPE_HEART_TX);
#ifdef ROOMSCOPE_WIFI_C
  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(SENSING_SSID,SENSING_KEY,11);
#endif
}

void loop(){
#ifdef ROOMSCOPE_WIFI_C
  reportHeartStation(sendWireless);
#else
  reportHeartStation();
#endif
}
