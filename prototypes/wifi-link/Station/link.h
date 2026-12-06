// Dedicated two-board RoomScope link. Both stations continue streaming LD2410C at 5 Hz.
#include <WiFi.h>
#include <esp_wifi.h>
#include <esp_now.h>
#include <math.h>
#ifndef ROOMSCOPE_TX
#define ROOMSCOPE_TX 0
#endif
static const uint8_t senderMac[]={0x02,0x52,0x53,0x81,0x03,0x11};
static const uint8_t broadcastMac[]={255,255,255,255,255,255};
static esp_err_t linkStatus;
struct Spectrum { int8_t iq[64]; uint32_t timestamp; };
static QueueHandle_t spectra;
static float previous[32],totalDelta;
static uint32_t lastStamp,pairs,packetId;

static void capture(void*,wifi_csi_info_t *p){
 if(!p||!p->buf||p->len<128||memcmp(p->mac,senderMac,6)||p->rx_ctrl.sig_mode!=1||
    p->rx_ctrl.cwb||p->rx_ctrl.channel!=11)return;
 Spectrum f;
 // Use LLTF bins away from the DC, guard and potentially invalid first word.
 memcpy(f.iq,p->buf+12,32); memcpy(f.iq+32,p->buf+84,32);
 f.timestamp=p->rx_ctrl.timestamp;
 xQueueSend(spectra,&f,0);
}
static esp_err_t beginLink(){
 WiFi.persistent(false);WiFi.mode(WIFI_STA);WiFi.setAutoReconnect(false);
 WiFi.disconnect(false,false);WiFi.setSleep(false);
 esp_err_t e=esp_wifi_set_bandwidth(WIFI_IF_STA,WIFI_BW_HT20);
 if(e!=ESP_OK)return e;
 e=esp_wifi_set_channel(11,WIFI_SECOND_CHAN_NONE);if(e!=ESP_OK)return e;
 if(ROOMSCOPE_TX){
  e=esp_wifi_set_mac(WIFI_IF_STA,senderMac);if(e!=ESP_OK)return e;
  e=esp_now_init();if(e!=ESP_OK)return e;
  esp_now_peer_info_t peer={};memcpy(peer.peer_addr,broadcastMac,6);
  peer.channel=11;peer.ifidx=WIFI_IF_STA;
  e=esp_now_add_peer(&peer);if(e!=ESP_OK)return e;
  esp_now_rate_config_t rate={};rate.phymode=WIFI_PHY_MODE_HT20;rate.rate=WIFI_PHY_RATE_MCS0_LGI;
  return esp_now_set_peer_rate_config(broadcastMac,&rate);
 }
 spectra=xQueueCreate(20,sizeof(Spectrum));if(!spectra)return ESP_ERR_NO_MEM;
 wifi_csi_config_t cfg={};cfg.lltf_en=true;cfg.htltf_en=true;cfg.channel_filter_en=true;
 e=esp_wifi_set_promiscuous(true);if(e!=ESP_OK)return e;
 e=esp_wifi_set_csi_config(&cfg);if(e!=ESP_OK)return e;
 e=esp_wifi_set_csi_rx_cb(capture,nullptr);if(e!=ESP_OK)return e;
 return esp_wifi_set_csi(true);
}
static void pollLink(){
 if(linkStatus!=ESP_OK)return;
 if(ROOMSCOPE_TX){
  static uint32_t sentAt;
  if(millis()-sentAt>=25){
   sentAt=millis();uint32_t probe[]={0x52534349,packetId++};
   esp_now_send(broadcastMac,(uint8_t*)probe,sizeof(probe));
  }
  return;
 }
 Spectrum f;
 while(xQueueReceive(spectra,&f,0)==pdTRUE){
  float db[32],mean=0,delta=0;
  for(int i=0;i<32;i++){
   const int re=f.iq[2*i],im=f.iq[2*i+1];
   db[i]=10*log10f(1.f+re*re+im*im);mean+=db[i]/32;
  }
  for(int i=0;i<32;i++){db[i]-=mean;delta+=fabsf(db[i]-previous[i])/32;previous[i]=db[i];}
  if(lastStamp&&f.timestamp-lastStamp<90000){pairs++;totalDelta+=delta;}
  lastStamp=f.timestamp;
 }
}
static void reportLink(){
 Serial.printf(",\"link\":{\"role\":\"%s\",\"error\":%d,\"pairs\":%lu,\"change\":",ROOMSCOPE_TX?"tx":"rx",int(linkStatus),(unsigned long)pairs);
 if(pairs>=3)Serial.print(totalDelta/pairs,3);else Serial.print("null");
 Serial.print("}");pairs=0;totalDelta=0;
}
