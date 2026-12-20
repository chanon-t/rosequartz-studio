// Static diffuse, cosine-weighted accessibility and soft direct lighting.
// Uses the Embree 4 C ABI. Geometry and emitter coordinates are in metres.
#include <cmath>
#include <cstring>
#include <cstdio>
#include <algorithm>
#include <vector>
#include <cstdlib>
#include <cstdint>
using namespace std;
struct P{
 float x,y,z;
 P operator+(P b)const{return {x+b.x,y+b.y,z+b.z};}
 P operator-(P b)const{return {x-b.x,y-b.y,z-b.z};}
 P operator*(P b)const{return {x*b.x,y*b.y,z*b.z};}
 P operator*(float b)const{return {x*b,y*b,z*b};}
 float dot(P b)const{return x*b.x+y*b.y+z*b.z;}
 P cross(P b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
 float len()const{return sqrt(dot(*this));}
 P norm()const{return *this*(1.f/max(.0000001f,len()));}
};
struct alignas(16) Ray{P o;float start;P d;float time,end;unsigned mask,id,flags;};
struct Vertex{P p,n,c;};
using H=void*;
extern "C" {
 H rtcNewDevice(const char*); H rtcNewScene(H); H rtcNewGeometry(H,int);
 void rtcSetSharedGeometryBuffer(H,int,unsigned,int,void*,size_t,size_t,size_t);
 void rtcCommitGeometry(H); unsigned rtcAttachGeometry(H,H);void rtcCommitScene(H);
 void rtcOccluded1(H,Ray*,void*);int rtcGetDeviceError(H);
}
H scene;
bool clear(P o,P d,float t){
 Ray r={o,.00018f,d,0,t,~0u,0,0};rtcOccluded1(scene,&r,nullptr);return r.end>0;
}
constexpr float TAU=6.2831853f;
float sat(float x){return clamp(x,0.f,1.f);}
int main(int argc, char** argv){
 const bool screen=argc<2 || strcmp(argv[1],"--orb-lighting")!=0;
 FILE*f=fopen("raw","rb");unsigned N,T;fread(&N,4,1,f);fread(&T,4,1,f);
 vector<Vertex>a(N);vector<unsigned>b(3*T);fread(a.data(),sizeof(Vertex),N,f);fread(b.data(),12,T,f);fclose(f);
 H d=rtcNewDevice(nullptr);scene=rtcNewScene(d);H g=rtcNewGeometry(d,0);
 rtcSetSharedGeometryBuffer(g,1,0,0x9003,a.data(),0,sizeof(Vertex),N);
 rtcSetSharedGeometryBuffer(g,0,0,0x5003,b.data(),0,12,T);
 rtcCommitGeometry(g);rtcAttachGeometry(scene,g);rtcCommitScene(scene);
 int e=rtcGetDeviceError(d);if(e){printf("Error %d\n",e);return 1;}
 vector<unsigned char>cols(3*N);
 int sample=getenv("SAMPLES")?atoi(getenv("SAMPLES")):24;
 #pragma omp parallel for schedule(dynamic,256)
 for(int i=0;i<(int)N;i++){
  P p=a[i].p,n=a[i].n,o=p+n*.00055f;
  P h=(abs(n.y)<.98f? P{0,1,0}:P{1,0,0}).cross(n).norm(),v=n.cross(h);
  float ao=0;
  for(int j=0;j<sample;j++){
   float s=(j+.5f)/sample,ang=j*2.39996323f;
   P w=(h*cos(ang)+v*sin(ang))*sqrt(s)+n*sqrt(1-s);
   float rad=.016f*exp(4.4f*fmod(j*.75487767f+.226f,1.f));
   ao+=clear(o,w,rad)?1:0;
  }
  ao/=sample;
  float up=n.y*.5f+.5f;
  P ambient=P{.264,.201,.324}+P{.163,.151,.204}*up;
  P col=ambient*(.10f+.90f*pow(ao,1.7f));
  auto lit=[&](P center,P du,P dv,P tint,float soft,float power){
   P diff=center-o;float dist=diff.len(); if(dist<.001f)return;
   float val=power/(soft+dist*dist);
   if(val<.015f||diff.dot(n)<-du.len()-dv.len())return;
   float w=0;int s=max(4,sample/2);
   for(int j=0;j<s;j++){
    P u=diff+du*(2*((j+.5f)/s)-1)+dv*(2*fmod(.618034f*j+.1f,1.f)-1);
    float l=u.len(),c=n.dot(u)/l;
    if(c>0&&clear(o,u*(1/l),l-.001f))w+=c;
   }
   col=col+tint*(w*val/s*(.5f+.5f*ao));
  };
  lit({1.16f,2.52f,1.25f},{.86f,0,0},{0,0,.75f},{1,.652,.424},2.25,3.79);
  lit({-1.21f,1.59f,-2.77f},{.68f,0,0},{0,.71f,0},{.299,.439,1},.8,2.93);
  lit({-1.84f,1.60f,-1.35f},{0,0,.94f},{0,.71f,0},{.34,.423,1},1,2.43);
  lit({-.39f,1.78f,1.33f},{.66f,0,0},{0,.5f,0},{1,.80,.77},1.1,1.12);
  if(p.z<-.35f&&p.x>-.65f){
   lit({.703f,1.167f,-2.466f},{.113f,0,0},{0,.11f,0},{1,.455,.125},.029,.132);
   for(float y:{.644f,.976f,1.42f,1.75f,2.08f}){
    if(p.y>y || p.y<y-.65 || p.x<-.15f || p.x>1.95f)continue;
    lit({.809f,y-.031f,-2.462f},{.35f,0,0},{0,0,.018f},{1,.53,.224},.066,y==.644f?.053:.217);
   }
  }
  if(p.x>.98f)lit({2.11f,1.41f,.82f},{0,.16,0},{0,0,.08f},{1,.53,.24},.08,.34);
  if(screen&&p.z>.22f&&p.z<1.02f&&p.y>.65f)lit({0,.883f,.56f},{.23,0,0},{0,.11f,0},{.52,.57,1},.033,.027);
  // Soft occlusion from the seated host, independent of her individual poses.
  if(p.y<.704f){
    float r=p.x*p.x+(p.z-.126f)*(p.z-.126f);
    col=col*(1-.36f*exp(-r/.126f));
  }
  if(p.z<-.61 && p.x<-1.48f && p.y<.1f)col=col+P{.092,.085,.22}*up;
  col=col*a[i].c;
  float c[3]={col.x,col.y,col.z};
  for(int j=0;j<3;j++){
    float L=c[j];if(L>.7f)L=.7f+.3f*(1-exp((.7f-L)/.3f));
    cols[3*i+j]=round(255*sqrt(sat(L)));
  }
 }
 f=fopen("lit","wb");fwrite(cols.data(),1,cols.size(),f);fclose(f);
}
