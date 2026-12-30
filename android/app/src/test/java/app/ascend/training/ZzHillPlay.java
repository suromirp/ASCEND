// A made-up hill run, written while looking for I-1138. It checks nothing yet: before a merge it becomes real tests or goes.
package app.ascend.training;
import java.util.*;
import org.junit.Test;
public class ZzHillPlay {
    static final double LAT=54,LON=4,ML=1/111195.0,MO=ML/Math.cos(Math.toRadians(LAT));
    static RouteFollower f(List<double[]> l, List<RouteFollower.Cue> c){double[] a=new double[l.size()],o=new double[l.size()];for(int i=0;i<a.length;i++){a[i]=LAT+l.get(i)[1]*ML;o[i]=LON+l.get(i)[0]*MO;}return new RouteFollower(a,o,c,8);}
    static class R{RouteFollower f;long now;double noise,x,y;Random r=new Random(7);StringBuilder s=new StringBuilder();int rep;
        R(RouteFollower f,double n){this.f=f;noise=n;}
        void fix(double sp,double b){now+=1000;String k=f.fix(LAT+(y+r.nextGaussian()*noise)*ML,LON+(x+r.nextGaussian()*noise)*MO,Math.max(5,noise*1.5),sp,b,now);if(k!=null)s.append(" [").append(rep).append("] ").append(k).append('@').append(Math.round(f.alongM())).append("/y").append(Math.round(y)).append(" t").append(now/1000);}
        R to(double tx,double ty,double sp){double L=Math.hypot(tx-x,ty-y),b=(Math.toDegrees(Math.atan2(tx-x,ty-y))+360)%360,sx=x,sy=y;for(double d=sp;d<L;d+=sp){x=sx+(tx-sx)*d/L;y=sy+(ty-sy)*d/L;fix(sp,b);}x=tx;y=ty;fix(sp,b);return this;}
    }
    static List<double[]> laps(double hill,int n){List<double[]> l=new ArrayList<>();l.add(new double[]{0,0});l.add(new double[]{400,0});l.add(new double[]{400,600});for(int i=0;i<n;i++){l.add(new double[]{400,600+hill});l.add(new double[]{400,600});}l.add(new double[]{400,0});l.add(new double[]{0,0});return l;}
    static List<RouteFollower.Cue> cues(double total){return Arrays.asList(new RouteFollower.Cue("left",400,400),new RouteFollower.Cue("right",total-400,total-400));}
    static void play(String name,List<double[]> line,double total,double up,int reps,double noise,double cut){
        R r=new R(f(line,cues(total)),noise);r.to(400,0,2.6).to(400,600,2.6);
        for(int i=1;i<=reps;i++){r.rep=i;r.to(400,600+up,2.8);r.to(400,600,1.4);}
        r.rep=99;r.to(400,0,2.6).to(0,0,2.6);
        System.out.println("PLAY "+name+" n"+noise+" done="+r.f.isDone()+r.s);}
    @Test public void go(){for(double n:new double[]{0,4}){
        play("exact 6x170",laps(170,6),2000+12*170,170,6,n,0);
        play("hill 300, turn at 168, line 5 laps, 9 reps",laps(300,5),2000+3000,168,9,n,0);
        play("hill 120 full, line 12, 9 reps",laps(120,12),2000+24*120,120,9,n,0);
        play("hill 168 full, line 6, 9 reps",laps(168,6),2000+12*168,168,9,n,0);
        play("hill 168, line 1 out and back",laps(168,1),2000+2*168,168,9,n,0);
        // round loop: up the hill once and on
        List<double[]> loop=Arrays.asList(new double[]{0,0},new double[]{400,0},new double[]{400,1200},new double[]{0,1200},new double[]{0,0});
        R r=new R(f(loop,Arrays.asList(new RouteFollower.Cue("left",400,400),new RouteFollower.Cue("left",1600,1600),new RouteFollower.Cue("left",2000,2000))),n);
        r.to(400,0,2.6).to(400,600,2.6);for(int i=1;i<=9;i++){r.rep=i;r.to(400,768,2.8).to(400,600,1.4);}r.rep=99;r.to(400,1200,2.6).to(0,1200,2.6).to(0,0,2.6);
        System.out.println("PLAY round loop n"+n+" done="+r.f.isDone()+r.s);
    }}
}
