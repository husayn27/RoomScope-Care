#define ROOMSCOPE_AUTO 1
#include "link.h"
#include "thermal.h"
#include "radar.h"
#include "heart.h"

WiFiUDP telemetry;
char role='?';
uint32_t bootId, sequence, lastReport;
int heartRx=16, heartTx=17;

void openRadar() {
  used=0;
  radar.begin(256000,SERIAL_8N1,16,17);
}

// Only accept a complete reply to the read-only HP-LED status query.
bool heartResponds(int rx,int tx) {
  const uint8_t query[]={0x53,0x59,1,0x83,0,1,0x0f,0x40,0x54,0x43};
  uint8_t reply[10]={};
  Serial1.begin(115200,SERIAL_8N1,rx,tx);
  Serial1.write(query,sizeof(query));
  uint32_t start=millis();
  bool found=false;
  while(!found && millis()-start<350) {
    while(Serial1.available() && !found) {
      memmove(reply,reply+1,9); reply[9]=Serial1.read();
      uint8_t sum=0;
      for(unsigned i=0;i<7;i++) sum+=reply[i];
      found=memcmp(reply,query,6)==0 && reply[6]<=1 && reply[7]==sum &&
            reply[8]==0x54 && reply[9]==0x43;
    }
    delay(1);
  }
  Serial1.end();
  return found;
}

void setup(){
  Serial.begin(115200);
  bootId=esp_random();
  thermal::begin();
  radar.setRxBufferSize(2048);
}

void discover(){
  // The camera can take a second to deliver a frame. Give it time before
  // assigning the radar-only role. No radar target is needed for this test.
  openRadar();
  bool camera=false;
  lastRadar=0;
  uint32_t start=millis(),lastProbe=start-200;
  while(millis()-start<2300){
    while(radar.available()) ingest(radar.read());
    if(!camera && millis()-lastProbe>=200){
      lastProbe=millis();camera=thermal::read();
    }
    delay(1);
  }
  if(camera || lastRadar){
    role=camera?'A':'B';
    isSender=role=='B';
    linkStatus=beginLink();
    return;
  }
  radar.end();
  if(heartResponds(16,17)){heartRx=16;heartTx=17;}
  else if(heartResponds(26,27)){heartRx=26;heartTx=27;}
  else {
    Serial.println("{\"station\":\"roomscope1\",\"id\":\"?\",\"stage\":\"Checking radar, thermal and C1001\"}");
    return;
  }
  role='C';
  beginHeartStation(heartRx,heartTx);
}

void loop(){
  if(role=='?'){discover();return;}
  if(role=='C'){reportHeartStation();return;}
  pollLink();
  while(radar.available()) ingest(radar.read());
  if(millis()-lastReport<200) return;
  lastReport=millis();
  char range[40]="null",link[128],extra[460]="",frame[760];
  if(lastRadar && millis()-lastRadar<700)
    snprintf(range,sizeof(range),"[%u,%u,%u]",state,moving,still);
  if(role=='A') thermal::append(extra,sizeof(extra));
  else if(thermal::read()){
    // A slow-starting camera identifies the corner station. Restart to switch
    // the Wi-Fi driver from sender to receiver before publishing that role.
    ESP.restart();
  }
  appendLink(link,sizeof(link));
  snprintf(frame,sizeof(frame),"{\"station\":\"roomscope1\",\"id\":\"%c\",\"boot\":%lu,\"rolesVersion\":2,\"seq\":%lu,\"radar\":%s%s%s}",role,(unsigned long)bootId,(unsigned long)sequence++,range,link,extra);
  Serial.println(frame);
  if(WiFi.status()==WL_CONNECTED && telemetry.beginPacket(WiFi.gatewayIP(),42110)){
    telemetry.write((const uint8_t*)frame,strlen(frame));telemetry.endPacket();
  }
}
