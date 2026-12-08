#if defined(ROOMSCOPE_HEART_ONLY)
#include "bedside.h"

void setup(){
  Serial.begin(115200);
  bedside::begin(16,17);
}
void loop(){
  static uint32_t lastReport;
  bedside::poll();
  if(millis()-lastReport<200) return;
  lastReport=millis();
  char fields[384];
  bedside::append(fields,sizeof(fields));
  Serial.printf("{\"station\":\"roomscope1\",\"id\":\"C\"%s}\n",fields);
}
#else
#include "link.h"
#if ROOMSCOPE_TX
#include "bedside.h"
#else
#include "thermal.h"
#endif
// LD2410C basic and engineering reports share the first 13 payload bytes.
#include "radar.h"
WiFiUDP telemetry;
uint32_t bootId, sequence, lastTick;

#ifdef ROOMSCOPE_THERMAL_RX
static constexpr int radarRxPin=16;
static constexpr unsigned radarBaud=256000;
static uint32_t serialBytes;

static void startRadarReceiver(){
  radar.begin(radarBaud,SERIAL_8N1,radarRxPin,-1);
}
#endif
void setup(){
  Serial.begin(115200); radar.setRxBufferSize(2048);
#ifdef ROOMSCOPE_THERMAL_RX
  startRadarReceiver();
#else
  radar.begin(256000,SERIAL_8N1,16,17);
#endif
#if ROOMSCOPE_TX
  bedside::begin();
#else
  thermal::begin();
#endif
  linkStatus=beginLink();
  bootId=esp_random();

}
void loop(){
#if ROOMSCOPE_TX
  bedside::poll();
#endif
  pollLink();
  while(radar.available()){
    ingest(radar.read());
#ifdef ROOMSCOPE_THERMAL_RX
    serialBytes++;
#endif
  }
  if(millis()-lastTick<200) return;
  lastTick=millis();
  char reading[40]="null",link[128],extra[460]="",frame[730];
  if(lastRadar && millis()-lastRadar<700)
    snprintf(reading,sizeof(reading),"[%u,%u,%u]",state,moving,still);
  appendLink(link,sizeof(link));
#if ROOMSCOPE_TX
  bedside::append(extra,sizeof(extra));
#else
  thermal::append(extra,sizeof(extra));
#endif
  snprintf(frame,sizeof(frame),"{\"station\":\"roomscope1\",\"id\":\"%s\",\"boot\":%lu,\"rolesVersion\":2,\"seq\":%lu,\"radar\":%s%s%s}",ROOMSCOPE_TX?"B":"A",(unsigned long)bootId,(unsigned long)sequence++,reading,link,extra);
#ifdef ROOMSCOPE_THERMAL_RX
  size_t length=strlen(frame);
  if(length && frame[length-1]=='}')
    snprintf(frame+length-1,sizeof(frame)-length+1,",\"rxPin\":%d,\"baud\":%u,\"rxBytes\":%lu,\"sda\":%d,\"scl\":%d}",radarRxPin,radarBaud,(unsigned long)serialBytes,thermal::sda,thermal::scl);
#endif
  Serial.println(frame);
  if(WiFi.status()==WL_CONNECTED && telemetry.beginPacket(WiFi.gatewayIP(),42110)){
    telemetry.write((const uint8_t*)frame,strlen(frame));telemetry.endPacket();
  }
}

#endif
