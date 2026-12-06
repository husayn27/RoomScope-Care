#include "link.h"
// LD2410C basic and engineering reports share the first 13 payload bytes.
HardwareSerial radar(2);
uint8_t packet[96], used=0, state=0;
uint16_t moving=0, still=0;
unsigned long lastRadar=0, lastTick=0;
uint32_t sequence=0;

void ingest(uint8_t b) {
  const uint8_t header[]={0xf4,0xf3,0xf2,0xf1};
  if (used<4 && b!=header[used]) { used=(b==header[0]); packet[0]=header[0]; return; }
  packet[used++]=b;
  if (used<6) return;
  unsigned len=packet[4]+256u*packet[5];
  if (len<13 || len+10>sizeof(packet)) { used=0; return; }
  if (used!=len+10) return;
  const uint8_t tail[]={0xf8,0xf7,0xf6,0xf5};
  if (!memcmp(packet+6+len,tail,4) && (packet[6]==1 || packet[6]==2) &&
      packet[7]==0xaa && packet[8]<=3 && packet[6+len-2]==0x55) {
    state=packet[8]; moving=packet[9]+256u*packet[10];
    still=packet[12]+256u*packet[13]; lastRadar=millis();
  }
  used=0;
}

void setup(){
  Serial.begin(115200); radar.setRxBufferSize(2048);
  radar.begin(256000,SERIAL_8N1,16,17);
  linkStatus=beginLink();

}
void loop(){
  pollLink();
  while(radar.available()) ingest(radar.read());
  if(millis()-lastTick<200) return;
  lastTick=millis();
  Serial.printf("{\"station\":\"roomscope1\",\"seq\":%lu,\"radar\":", (unsigned long)sequence++);
  if(lastRadar && millis()-lastRadar<700)
    Serial.printf("[%u,%u,%u]",state,moving,still);
  else Serial.print("null");
  reportLink(); Serial.println("}");
}
