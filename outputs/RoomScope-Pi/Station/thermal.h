// Panasonic AMG8833. Pixel registers contain little-endian, signed quarter degrees C.
#pragma once
#include <Wire.h>

namespace thermal {
static uint8_t address;
#ifdef ROOMSCOPE_THERMAL_RX
static int sda=21,scl=22;
#endif
static uint32_t attempted, configured;
static bool probed;
static int16_t pixels[64];

static bool writeRegister(uint8_t addr, uint8_t reg, uint8_t value) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  Wire.write(value);
  return Wire.endTransmission()==0;
}

static void begin() {
#ifdef ROOMSCOPE_THERMAL_RX
  Wire.begin(sda,scl,100000);
#else
  Wire.begin(21,22,400000);
#endif
  Wire.setTimeOut(25);
}

// Probe at most once a second so an unplugged camera cannot stall the radar.
static bool read() {
  const uint32_t now=millis();
  if(!address) {
    if(probed && now-attempted<1000) return false;
#ifdef ROOMSCOPE_THERMAL_RX
    if(probed){
      Wire.end();
      int prev=sda; sda=scl; scl=prev;
      begin();
    }
#endif
    attempted=now;
    probed=true;
    for(uint8_t addr : {0x69,0x68}) {
      if(!writeRegister(addr,0x00,0x00)) continue;
      delay(2);
      if(!writeRegister(addr,0x01,0x3f)) continue;
      delay(2);
      if(!writeRegister(addr,0x02,0x00)) continue;
      address=addr;
      configured=now;
      break;
    }
    return false;
  }
  if(now-configured<1000) return false;
#ifdef ROOMSCOPE_THERMAL_RX
  // Each read fits within a 32-byte I2C transfer.
  for(unsigned first=0;first<64;first+=16){
    Wire.beginTransmission(address);
    Wire.write(uint8_t(0x80+2*first));
    if(Wire.endTransmission(false)!=0 || Wire.requestFrom(address,size_t(32))!=32){
      address=0;return false;
    }
    for(unsigned i=first;i<first+16;i++){
      int low=Wire.read(),high=Wire.read();
      int code=((high&15)<<8)|low;
      pixels[i]=(code&0x800)?code-4096:code;
    }
  }
#else
  Wire.beginTransmission(address);
  Wire.write(0x80);
  if(Wire.endTransmission(false)!=0 || Wire.requestFrom(address,size_t(128))!=128) {
    address=0;
    return false;
  }
  for(unsigned i=0;i<64;i++) {
    int low=Wire.read(),high=Wire.read();
    int code=((high&15)<<8)|low;
    pixels[i]=(code&0x800)?code-4096:code;
  }
#endif
  return true;
}

static void append(char *out,size_t n) {
  const bool complete=read();
  if(!complete) {
    snprintf(out,n,",\"thermal\":{\"address\":%u,\"qC\":null}",address);
    return;
  }
  size_t used=snprintf(out,n,",\"thermal\":{\"address\":%u,\"qC\":[",address);
  for(unsigned i=0;i<64;i++) {
    int added=snprintf(out+used,n-used,"%s%d",i?",":"",int(pixels[i]));
    if(added<0 || size_t(added)>=n-used) { out[0]=0;return; }
    used+=added;
  }
  snprintf(out+used,n-used,"]}");
}
}
