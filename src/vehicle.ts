export class Vehicle {
  // A compact single-track model: longitudinal force, aero load, and a bicycle-model yaw response.
  x=0; z=0; heading=0; speed=0; yawRate=0; throttle=0; brake=0; rpm=1100; gear=1; progress=0; private previousProgress=0;
  private readonly mass=798;
  private readonly power=745_000;
  private readonly maxBrake=24_000;
  private readonly drag=.78;
  private readonly downforce=4.8;
  private readonly wheelbase=3.6;
  private readonly maxSteer=.47;
  step(dt:number,keys:Set<string>):boolean{
    this.throttle=+(keys.has('w')||keys.has('arrowup')); this.brake=+(keys.has('s')||keys.has('arrowdown'));
    const steer=(+(keys.has('d')||keys.has('arrowright')))-(+(keys.has('a')||keys.has('arrowleft')));
    const absSpeed=Math.abs(this.speed), grip=Math.min(1, Math.max(.32, 1-absSpeed*.00019));
    const downforce=this.downforce*absSpeed*absSpeed*.22;
    const drive=this.throttle*Math.min(this.power/Math.max(absSpeed,35),8300);
    const braking=this.brake*this.maxBrake*(this.speed>=0?1:-1);
    const aero=this.drag*this.speed*absSpeed;
    let accel=(drive-braking-aero)/this.mass;
    if(!this.throttle&&!this.brake)accel-=Math.sign(this.speed)*Math.min(1.8,absSpeed*1.5);
    this.speed+=accel*dt; if(Math.abs(this.speed)<.12&&!this.throttle)this.speed=0;
    const steerAngle=steer*this.maxSteer/(1+absSpeed*.035);
    const targetYaw=this.speed/this.wheelbase*Math.tan(steerAngle)*grip;
    const response=Math.min(1,dt*(2.5+downforce*.012)); this.yawRate+=(targetYaw-this.yawRate)*response;
    this.heading+=this.yawRate*dt;
    this.x+=Math.sin(this.heading)*this.speed*dt; this.z+=Math.cos(this.heading)*this.speed*dt;
    const lateral=Math.abs(this.x); if(lateral>7.2){this.speed*=Math.max(.88,1-(lateral-7.2)*dt*.23);this.x-=Math.sign(this.x)*(lateral-7.2)*dt*.65;}
    const d=((this.z%1000)+1000)%1000; this.progress=d/1000;
    const crossed=this.previousProgress>.91&&this.progress<.09&&this.speed>6;this.previousProgress=this.progress;
    const wheelRpm=absSpeed*60/(2*Math.PI*.35);this.gear=Math.max(1,Math.min(8,Math.floor(absSpeed/37)+1));this.rpm=Math.max(1000,Math.min(12500,wheelRpm/this.gear*2.1+this.throttle*1800));
    return crossed;
  }
  reset(){this.x=0;this.z=0;this.heading=0;this.speed=0;this.yawRate=0;this.previousProgress=0;}
}
