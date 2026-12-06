#pragma once
#include "DFRobot_HumanDetection.h"

DFRobot_HumanDetection sensor(&Serial1);
struct Measurement {
  const char *stage;
  int mode, presence, motion, heart, breath, bed, sleep, fall;
  uint32_t at, heartAt, breathAt;
};
QueueHandle_t snapshots, modeRequests;
// Zero selects bedside sleep monitoring. A positive value is the overhead height in cm.
static void publish(const char *stage,int mode=-1,int p=-1,int m=-1,int hr=-1,int br=-1,int bed=-1,int sleep=-1,int fall=-1,uint32_t heartAt=0,uint32_t breathAt=0){
  Measurement value={stage,mode,p,m,hr,br,bed,sleep,fall,millis(),heartAt,breathAt};
  xQueueOverwrite(snapshots,&value);
}

void sampleHeart(void *){
  int height=0;
  for(;;){
    xQueueReceive(modeRequests,&height,0);
    const auto mode=height?sensor.eFallingMode:sensor.eSleepMode;
    publish("Initializing C1001");
    if(sensor.begin()!=0){publish("C1001 initialization timed out");delay(1500);continue;}
    publish(height?"Setting overhead fall mode":"Setting sleep mode");
    if(sensor.configWorkMode(mode)!=0) continue;
    if(height) sensor.dmInstallHeight(height);
    if(sensor.configLEDLight(sensor.eHPLed,1)!=0 || sensor.sensorRet()!=0) continue;
    if(sensor.getWorkMode()!=mode || (height && sensor.dmGetInstallHeight()!=height)){
      publish("Waiting for verified sensor configuration");delay(1000);continue;
    }
    uint32_t lastSleepPoll=millis()-5000;
    int bed=-1,sleep=-1,missedCycles=0;
    for(;;){
      int requested;
      if(xQueuePeek(modeRequests,&requested,0)==pdTRUE && requested!=height) break;
      int p=sensor.smHumanData(sensor.eHumanPresence),m=sensor.smHumanData(sensor.eHumanMovement);
      if(height){
        int fall=sensor.getFallData(sensor.eFallState);
        if(p>1 && m>2 && fall>1) break;
        publish("Reading overhead radar",mode,p,m,-1,-1,-1,-1,fall<=1?fall:-1);
      }else{
        const int hr=sensor.getHeartRate();
        const uint32_t heartAt=millis();
        const int br=sensor.getBreatheValue();
        const uint32_t breathAt=millis();
        if(p!=1){bed=-1;sleep=-1;}
        const bool reply=p<=1 || m<=2 || hr!=255 || br!=255;
        missedCycles=reply?0:missedCycles+1;
        if(!reply){
          publish("Waiting for C1001 replies");
          if(missedCycles>=3) break;
        }else{
          publish("Reading bedside radar",mode,p,m,hr,br,bed,sleep,-1,heartAt,breathAt);
        }
        // Publish vitals before the lower-priority posture queries. Stale
        // posture is discarded if the radar loses the resident.
        if(p==1 && millis()-lastSleepPoll>=5000){
          bed=sensor.smSleepData(sensor.eInOrNotInBed);
          sleep=sensor.smSleepData(sensor.eSleepState);
          if(bed>1)bed=-1;
          if(sleep>3)sleep=-1;
          lastSleepPoll=millis();
        }
      }
      delay(350);
    }
  }
}
void beginHeartStation(int rx, int tx){
  Serial1.begin(115200,SERIAL_8N1,rx,tx);
  snapshots=xQueueCreate(1,sizeof(Measurement));modeRequests=xQueueCreate(1,sizeof(int));
  if(snapshots && modeRequests) xTaskCreate(sampleHeart,"C1001",6144,nullptr,1,nullptr);
}
void reportHeartStation(void (*sendFrame)(const char *, size_t) = nullptr){
  static char command[24];static size_t used;static bool overflow;
  while(Serial.available()){
    int c=Serial.read();
    if(c=='\n'){
      command[used]=0;
      int height=-1;
      if(!strcmp(command,"SLEEP")) height=0;
      else if(!strncmp(command,"FALL ",5)){
        char *end; long n=strtol(command+5,&end,10);
        if(!*end && n>0 && n<=65535) height=n;
      }
      if(!overflow && height>=0 && modeRequests) xQueueOverwrite(modeRequests,&height);
      used=0;overflow=false;
    }else if(c!='\r'){
      if(used<sizeof(command)-1)command[used++]=c;else overflow=true;
    }
  }
  Measurement v={"Starting heart station",-1,-1,-1,-1,-1,-1,-1,-1,0,0,0};
  if(snapshots) xQueuePeek(snapshots,&v,0);
  static const uint32_t bedsideBoot=esp_random();
  const uint32_t now=millis(), heartAge=now-v.heartAt, breathAge=now-v.breathAt;
  bool fresh=v.mode>0 && now-v.at<7000;
  bool stable=fresh && v.mode==2 && v.presence==1 && v.motion==1;
  char raw[195]="";
#ifdef ROOMSCOPE_RAW_VITALS
  auto reason=[&](int n,uint32_t age,int low,int high){
    if(!fresh)return "offline";
    if(v.mode!=2)return "mode";
    if(n==-1 || n==0 || n==255)return "no_sample";
    if(age>2000)return "stale";
    if(!stable)return "unstable";
    return n<low || n>high ? "implausible":"ok";
  };
  snprintf(raw,sizeof(raw),",\"heartRaw\":%d,\"breathRaw\":%d,\"heartRawAge\":%lu,\"breathRawAge\":%lu,\"stable\":%s,\"heartQuality\":\"%s\",\"breathQuality\":\"%s\"",
    v.heart,v.breath,(unsigned long)heartAge,(unsigned long)breathAge,stable?"true":"false",
    reason(v.heart,heartAge,30,200),reason(v.breath,breathAge,4,60));
#endif
  char frame[768];
  int size=snprintf(frame,sizeof(frame),"{\"station\":\"roomscope1\",\"id\":\"C\",\"boot\":%lu,\"vitals\":{\"sample\":%lu,\"heartAgeMs\":%ld,\"breathAgeMs\":%ld,\"activityVersion\":1,\"online\":%s,\"mode\":%d,\"presence\":%d,\"motion\":%d,\"heart\":%d,\"breath\":%d,\"bed\":%d,\"sleep\":%d,\"fall\":%d,\"stage\":\"%s\"%s}}\n",
    (unsigned long)bedsideBoot,(unsigned long)v.at,
    stable && v.heart>=60 && v.heart<=100 && heartAge<=2000?(long)heartAge:-1L,
    stable && v.breath>=10 && v.breath<=25 && breathAge<=2000?(long)breathAge:-1L,
    fresh?"true":"false",fresh?v.mode:-1,v.presence<=1?v.presence:-1,v.motion<=2?v.motion:-1,
    stable && v.heart>=60 && v.heart<=100 && heartAge<=2000?v.heart:-1,stable && v.breath>=10 && v.breath<=25 && breathAge<=2000?v.breath:-1,
    fresh?v.bed:-1,fresh?v.sleep:-1,fresh?v.fall:-1,v.stage,raw);
  if(size>0 && size<(int)sizeof(frame)){
    Serial.write((const uint8_t*)frame,size);
    if(sendFrame)sendFrame(frame,size);
  }
  delay(200);
}
