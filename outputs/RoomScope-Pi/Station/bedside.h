// C1001 query protocol. Keep UART1 nonblocking so the LD2410C continues at 5 Hz.
#pragma once
namespace bedside {
struct Reading {
  int value = -1;
  uint32_t when = 0;
  void set(int v, uint32_t now) { value = v; when = now; }
  int fresh(uint32_t now, uint32_t ttl = 3500) const {
    return now - when <= ttl ? value : -1;
  }
};
static Reading mode, presence, motion, heart, breathing;
static uint8_t buffer[256];
static unsigned count;
static uint32_t lastByte, lastFrame, lastRequest, switchedAt, frames;
static bool switching, pending;
static uint8_t awaitedGroup, awaitedCommand;
static uint32_t requests, rxBytes, rejected, startedAt;
static bool probeStatus = true;
static unsigned queryIndex;

static void request(uint8_t group, uint8_t command, uint8_t value = 15) {
  uint8_t data[] = {0x53,0x59,group,command,0,1,value,0,0x54,0x43};
  for (int i=0;i<7;i++) data[7] += data[i];
  Serial1.write(data,sizeof(data));
  awaitedGroup=group; awaitedCommand=command; pending=true;
  lastRequest=millis(); requests++;
}
static void invalidateRates() { heart.value = breathing.value = -1; }
static void accept(uint8_t group, uint8_t cmd, uint8_t v, uint32_t now) {
  if (group==2 && cmd==0xa8) {
    mode.set(v,now);
    if (v==1 && !switching) {
      request(2,8,2);
      switching=true; switchedAt=now; invalidateRates();
    }
    return;
  }
  if (mode.fresh(now,5000)!=2) return;
  if (group==0x80 && cmd==0x81) {
    presence.set(v<=1?v:-1,now);
    if(v!=1) invalidateRates();
  } else if(group==0x80 && cmd==0x82) {
    motion.set(v<=2?v:-1,now);
    if(v!=1) invalidateRates();
  } else if(presence.fresh(now)==1 && motion.fresh(now)==1 && cmd==0x82) {
    if(group==0x85) heart.set(v>=60 && v<=100?v:-1,now);
    if(group==0x81) breathing.set(v>=10 && v<=25?v:-1,now);
  }
}
static void ingest(uint8_t b, uint32_t now) {
  rxBytes++;
  if(now-lastByte>80) count=0;
  lastByte=now;
  if(count==0 && b!=0x53) return;
  if(count==1 && b!=0x59) {count=(b==0x53);return;}
  buffer[count++]=b;
  if(count<6) return;
  const unsigned length=(unsigned(buffer[4])<<8)|buffer[5];
  if(length>sizeof(buffer)-9) {rejected++;count=0;return;}
  if(count<length+9) return;
  uint8_t checksum=0;
  for(unsigned i=0;i<6+length;i++) checksum+=buffer[i];
  if(checksum==buffer[count-3] && buffer[count-2]==0x54 && buffer[count-1]==0x43) {
    lastFrame=now; frames++;
    if(buffer[2]==awaitedGroup && buffer[3]==awaitedCommand) pending=false;
    if(length==1) accept(buffer[2],buffer[3],buffer[6],now);
  } else rejected++;
  count=0;
}
static void begin(int rx=26, int tx=27) { Serial1.setRxBufferSize(2048); Serial1.begin(115200,SERIAL_8N1,rx,tx); startedAt=millis(); }
static void poll() {
  const uint32_t now=millis();
  while(Serial1.available()) ingest(Serial1.read(),now);
  if(now-startedAt<10000) return;
  if(switching && now-switchedAt<10500) return;
  switching=false;
  if(now-lastRequest<(pending?1000u:200u)) return;
  if(mode.fresh(now,5000)!=2) {
    if(probeStatus) request(1,0x83);
    else request(2,0xa8);
    probeStatus=!probeStatus;
    queryIndex=1;
    return;
  }
  const uint8_t queries[][2]={{2,0xa8},{0x80,0x81},{0x80,0x82},{0x85,0x82},{0x81,0x82}};
  request(queries[queryIndex][0],queries[queryIndex][1]);
  queryIndex=(queryIndex+1)%5;
}
static void append(char *out,size_t n) {
  const uint32_t now=millis();
  const bool online=frames && now-lastFrame<=3500;
  const bool ready=online && mode.fresh(now,5000)==2;
  const int p=ready?presence.fresh(now):-1, m=ready?motion.fresh(now):-1;
  const bool stable=p==1 && m==1;
  snprintf(out,n,",\"vitals\":{\"online\":%s,\"mode\":%d,\"presence\":%d,\"motion\":%d,\"heart\":%d,\"breath\":%d,\"frames\":%lu,\"rxBytes\":%lu,\"requests\":%lu,\"rejected\":%lu}",
    online?"true":"false",online?mode.fresh(now,5000):-1,p,m,stable?heart.fresh(now):-1,
    stable?breathing.fresh(now):-1,(unsigned long)frames,(unsigned long)rxBytes,(unsigned long)requests,(unsigned long)rejected);
}
}
