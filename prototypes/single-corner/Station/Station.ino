#include <Wire.h>
#include <math.h>

// LD2410C basic and engineering reports share the first 13 payload bytes.
HardwareSerial radar(2);
uint8_t packet[96], used=0, addr=0, state=0;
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

bool readPixels(float *out) {
  if (!addr) {
    for (uint8_t a : {0x69,0x68}) {
      Wire.beginTransmission(a);
      if (Wire.endTransmission()==0) { addr=a; break; }
    }
  }
  if (!addr) return false;
  for (int block=0; block<4; block++) {
    Wire.beginTransmission(addr); Wire.write(0x80+32*block);
    if (Wire.endTransmission(false)!=0 || Wire.requestFrom(addr,(uint8_t)32)!=32) { addr=0; return false; }
    for (int i=0;i<16;i++) {
      int v=Wire.read(); v|=(Wire.read()&15)<<8;
      out[block*16+i]=((v&0x800)?v-4096:v)*0.25f;
    }
  }
  return true;
}
void setup(){
  Serial.begin(115200); radar.setRxBufferSize(2048);
  radar.begin(256000,SERIAL_8N1,16,17);
  Wire.begin(21,22); Wire.setTimeOut(20);
}
void loop(){
  while(radar.available()) ingest(radar.read());
  if(millis()-lastTick<200) return;
  lastTick=millis(); float pixels[64]; bool thermal=readPixels(pixels);
  Serial.printf("{\"station\":\"roomscope1\",\"seq\":%lu,\"radar\":", (unsigned long)sequence++);
  if(lastRadar && millis()-lastRadar<700)
    Serial.printf("[%u,%u,%u]",state,moving,still);
  else Serial.print("null");
  Serial.print(",\"thermal\":");
  if(thermal){ Serial.print("["); for(int i=0;i<64;i++){if(i)Serial.print(","); Serial.print(pixels[i],2);} Serial.print("]"); }
  else Serial.print("null");
  Serial.println("}");
}
