/*! Eteru-ThreeJS-VFX e3044a5 | SPDX-License-Identifier: Apache-2.0 | Modified: bundled subset for TACTICAL.OS, see licenses/eteru-threejs-vfx/LICENSE and NOTICE */
function Rn(s,t,e){if(!s.phaseTiming?.length||t<=0||t>=1)return t;let a=0,o=0;for(let l of s.phaseTiming){let f=l[e],p=l[1-e];if(t===f)return p;if(t<f)return o+(p-o)*(t-a)/(f-a);a=f,o=p}return o+(1-o)*(t-a)/(1-a)}var Yn=(s,t)=>Rn(s,t,1);function Is(s,t,e=s.rate){if(!s.phaseTiming?.length||t<=0)return t;let a=s.duration/((e??1)*(s.energy??1)),o=t/a,l=Math.floor(o);return l>0&&!(s.repeat??s.loop)?t:a*(l+Yn(s,o-l))}function js(s){let t=new Set,e=new Set,a=new Set,o=0;function l(p){!p?.buffer||t.has(p.buffer)||(t.add(p.buffer),o+=p.buffer.byteLength)}function f(p){if(!p?.isTexture||e.has(p))return;e.add(p);let c=p.image;c?.data?l(c.data):o+=4*(c?.width||1)*(c?.height||1)}return s.traverse(p=>{if(p.geometry){for(let c of Object.values(p.geometry.attributes))l(c.array);l(p.geometry.index?.array),l(p.instanceMatrix?.array),l(p.instanceColor?.array)}for(let c of p.material?[].concat(p.material):[])if(!a.has(c)){a.add(c);for(let d of Object.values(c))f(d);for(let d of Object.values(c.uniforms||{}))f(d?.value);o+=8192}}),o}import*as it from"three";var Zn={1:"impact",2:"cut",3:"blast",4:"cut",5:"wave",8:"cut",9:"impact",14:"cut",17:"wave",18:"quake",22:"cut",23:"impact",25:"cut",26:"blast",33:"impact",35:"impact",36:"quake",37:"wave",40:"impact",41:"blast",42:"cut",43:"impact",44:"cut",45:"quake",46:"cut",47:"splash",48:"cut",49:"impact",50:"quake",51:"cut",52:"wave",54:"impact",57:"quake",61:"blast",65:"impact",69:"quake",73:"blast",74:"impact",78:"blast",79:"impact",80:"quake",81:"impact",82:"cut",83:"impact",85:"quake",88:"wave",89:"wave",91:"blast",92:"cut",96:"wave",97:"blast"},Kn=`52 Chain lift|Crown rise|Points fold|Oath seal
55 Hooks|Tension|Seal lock|Recoil
56 Twin vessels|Knot|Thread break|Loose ends
42 Anchor rise|Charge|Lightning|Ground current
53 Shackles|First lock|Second lock|Escape
53 Undertow|Cast|Hook set|Haul
62 Shackles|Vine climb|Bloom|Pollen
50 Near bank|Crossing|Far bank|Return
60 Threads|Stitching|Cut|Knot
54 Coils|Venom run|Jaw snap|Drain
49 Sun shower|Filling|Overflow|Last drops
43 Binding|Pages open|Constellation|Orbit
68 Plates|First beat|Second beat|Guard
50 Centre|Right swing|Crossing|Left swing
56 Reflection|Blade advance|Shatter|Glass fall
44 Censer|Smoke|Lids open|Gaze
38 Torch|Ignition|Fire circle|Embers
25 Bell|Backswing|Strike|Resonance
52 Signet|Descent|Stamp|Imprint
57 Stone seed|Root split|Branches|Flower
50 Midnight|Quarter turn|Noon|Return
49 Sand fall|Inversion|Turnover|Rising sand
63 Dial|Hand sweep|Escape|Spiral
81 Frost|Suspension|Release|Ice fall
50 Pendulums|Fanning|Crossing|Return
49 Sword rise|Cut|Reversal|Afterimages
41 Twin clocks|Charge|Arc transfer|Hand exchange
50 Engage|Index|Pawl strike|Reset
50 Suspension|Past poses|Crossing|Return
58 Sundial|Scan|Zenith|Shadow
59 Key|Insertion|Turn|Doors open
60 Two pans|Coin flight|Balance tips|Settle
75 Beam|Contact|Prism|Fan
36 Coffer|Latch|Lid release|Jewel rise
50 Shell|Rising jet|Pearl crest|Ebb
45 Arch|Conduction|Discharge|Afterglow
48 Slabs|Separation|Breach|Shaft
56 Dies|Compression|Strike|Minted coins
67 Horn|Pour|Seed fall|Sprouting
57 Enclosure|Hinges|Ice steps|Ascent
43 Anvil|Downstroke|Contact|Tempered blade
54 Axe spin|Descent|Ground strike|Heat wave
78 Bow|Draw|Arrow strike|Slipstream
47 Thorn ring|Lunge|Piercing|Barbs close
42 Buckler|Incident ray|Deflection|Crescent
67 Horizontal blade|Turn|Cleave|Divided seal
43 Mist|Sickle sweep|Cut|Veil parts
32 Pool|Trident rise|Surface break|Three crests
48 Handle|Travelling bend|Crack|Discharge
55 Paired blades|Approach|Hilt lock|Counterturn
76 Ramparts|Sliding walls|Path opens|Fortress
57 Corners|Draw in|Snare lock|Captured gem
56 Foam|Pillars rise|Crests meet|Passage
50 Mirrors|First pass|Reflection|Last mirror
53 Bars|Compression|Arc capture|Discharge
50 Roots|Ascent|Canopy|Descent
55 First step|Slabs rise|Crossing|Last step
53 Gate|Free fall|Impact|Ember bed
57 Steps|Lift|Spiral|Vortex
50 Helix|Rise|Crest|Circulation
63 Weighing|Dark stone|Light prevails|Equilibrium
43 Seal|Stroke|Cancellation|Sectors scatter
57 Scroll|First stroke|Signature|Ink sets
52 Stems|Leaf growth|Laurels meet|Star pulse
82 Sockets|Disc flight|Final lock|Seven lights
36 Tablets|Crack|Split|Letters fall
55 Light fan|Focus|Single ray|Mercy
62 Orbits|Inward flow|Accord|Ring
50 Diamond|Look right|Blink|Look left
67 Weights|Falling stones|Lever|Shield rise
50 Poles|Orbit|Alignment|Return
46 Dawn|Sunrise|Horizon|Rays open
49 Approach|Occultation|Crescent|Egress
49 Stars|Arrowhead|Thunder|Scorch
54 Frozen pair|Orbit|Collision|Ice fragments
50 Anchor|Flood|High tide|Ebb
50 Rigging|Gust|Full sail|Wake
61 Starlight|Cup fills|Five points|Radiance
56 Entry|Shell loss|Impact|Hot crater
61 Zodiac|Slide|Axis lock|Orbit
75 Gem|Fangs rise|Bite|Poison
64 Frost line|Crystals|Wall joins|Glint
56 Web|Falling drop|Capture|Rebound
55 Steel plate|Closing jaws|Clamp|Tempering
52 Lenses|Track|Focus|Refraction
39 Fault|Fracture|Venting|Cinders
67 Buds|Thorn cage|Open petals|Bloom
57 Dark core|Contraction|Seal|Lock
46 Crosswind|Vents|Turn|Updraft
67 Anchor|Descent|Submersion|Whirlpool
54 Foundation|Pillars|Throne|Crowning
61 Standards|Wind|Lightning|Aftershock
73 Spiral arms|Draw in|Blade charge|Edge glow
53 Closed eye|Crystal crown|Awakening|Gaze
56 Vortex|Petals|Rose opens|Rune
52 Foundation|Tiers rise|Monument|Rotation
62 Twin rings|Rings split|Wings spread|Glide
45 Furnace|Hammer swing|Forge|Fire crown
58 Pillars|Arches|Keystone|Passage
61 Standards|Sword turn|Investiture|Radiance`.split(`
`).map(s=>({pivot:Number(s.slice(0,2))/100,titles:s.slice(3).split("|")})),ns=s=>Kn[s].pivot,$o=Object.fromEntries(Object.entries(Zn).map(([s,t])=>[s,[ns(s),t]]));function Bs(s){if(s.main===!1||s.shieldMode==="still")return[];let{kind:t,id:e,variant:a}=s,o=(f,p,c,d,n=0,h=0)=>({at:f,type:p,power:c,span:d,x:n,y:h});if(t==="tide")switch(a){case 2:return[o(.16,"splash",.48,.37,0,.91)];case 3:return[o(.46,"impact",.61,.27,.39,-.54),o(.745,"quake",1.04,.46,-.15,-1)];case 4:return[o(.107,"splash",.65,.3,0,.93),o(.789,"splash",.32,.29,.12,-.7)];case 5:return[o(.49,"wave",.36,.63,.94,.18),o(.665,"splash",.52,.47,.69,-.74)];case 6:return[o(.48,"cut",.66,.25,.84,.48)];default:return[]}if(t==="biome"||t==="tempest"||t==="duel"){if(s.loop||!s.cues)return[];if(t==="biome"&&[2901,2904,2907,2908,2910,2920,2921,2923,2927,2929,2940,2954,2970,2974,2975,2976,2977,2979,2981,2987,2993,2996,3e3].includes(e))return[];if(t==="tempest"&&[3902,3909,3911,3917,3929,3961,3962,3963,3965,3966,3970,3974,3977,3985,3996].includes(e))return[];let f=s.cues.split(" ").map(w=>w.split(":")),p=[],c=(w,G,M,v,T)=>{let m=T*Math.PI/180;p.push(o(w,G,M,v,Math.cos(m),Math.sin(m)))},d=s.scaleTag==="epic"?1.13:s.scaleTag==="small"?.76:.94,n={crash:[.698,"impact",.74,.34,-90],comet:[.698,"impact",.83,.41,-56],crush:[.21,"quake",.66,.39,-87],fissure:[.315,"quake",.44,.36,9],tremor:[.315,"quake",.34,.3,-9],jaws:[.587,"impact",.39,.18,-90],burst:[.229,"blast",.77,.35,89],flare:[.223,"blast",.5,.28,66],bolt:[.296,"impact",.46,.21,90],cross:[.31,"cut",.49,.18,29],cut:[.31,"cut",.49,.21,31],sabre:[.309,"cut",.38,.19,11],claw:[.31,"cut",.32,.2,-151],axe:[.312,"cut",.54,.23,-65],parry:[.31,"impact",.39,.15,-52],counter:[.31,"cut",.38,.2,16],lance:[.315,"cut",.34,.16,0],auger:[.323,"impact",.38,.22,0],pressure:[.398,"wave",.44,.38,16],slug:[.403,"impact",.36,.2,0]};t==="duel"&&c(.444,"impact",d*(/[hab]/.test(s.arms)?.92:.63),.24,s.tilt||0),t==="tempest"&&f.some(([w])=>n[w])&&c(.43,"blast",d*.36,.21,s.tilt||0);for(let[w,G,M,,v]of f){if(!n[w])continue;let[T,m,A,S,k]=n[w],u=(+G+(M-G)*T)*.01;c(u,m,d*A,S,k+(+v||0))}let h=[];for(let w of p.sort((G,M)=>M.power-G.power))if(h.every(G=>Math.abs(G.at-w.at)*s.duration>.29)&&h.push(w),h.length===3)break;return h.sort((w,G)=>w.at-G.at)}let l=s.style==="stylized"||s.style==="toon"||s.style==="cartoon";if(t==="wave"){if([39,159,161,181,185,191,192,414,691,745,725].includes(e))return[];let f=[475,476,560,596,603,957,963].includes(e),p=f?1.06:e===163?.19:e===165?.56:.44;return l?[o(.44,"wave",p,.43,.98,.18)]:[o(.49,"wave",p*.68,.55,-.33,.75),o(.68,f?"impact":"splash",p,.49,.42,-.86)]}if(t==="splash"){if([301,302,303,309,310,323].includes(e))return[o(.12,"cut",e===302?.53:.3,.18,.93,.29)];if(![44,154,162,340,384,430,606].includes(e))return[];let f=e===606||e===162,p=o(.09,e===606?"blast":"splash",f?.7:e===154?.2:.43,.32,.1,.96);return f?[p,o(l?.78:.836,"splash",.28,.19,.33,-.74)]:[p]}return t==="ripple"&&[350,516,541,546,780,966].includes(e)?[o(.085,"wave",e===966?.57:.33,.31,.23,.68)]:t==="fountain"&&!s.loop&&[195,342,413,956].includes(e)?[o(.057,"blast",e===956?.84:.43,.36,.19,.87)]:t==="waterfall"&&e===179?[o(.058,"splash",.54,.44,.2,.9)]:[]}import*as na from"three";import*as ut from"three";function ga(s){let t=new Uint8Array(131072);for(let a=0;a<t.length;a+=2)t[a]=s()*256;for(let a=0;a<256;a++)for(let o=0;o<256;o++)t[2*(o+a*256)+1]=t[2*((o+37&255)+(a+17&255)*256)];let e=new ut.DataTexture(t,256,256,ut.RGFormat);return e.magFilter=e.minFilter=ut.LinearFilter,e.wrapS=e.wrapT=ut.RepeatWrapping,e.needsUpdate=!0,e}var _a=`
  float slab(sampler2D source,vec3 p){
    vec3 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    vec2 samplePair=texture2D(source,(i.xy+f.xy+i.z*vec2(37.,17.)+.5)/256.).rg;
    return mix(samplePair.x,samplePair.y,f.z);
  }
  float billow(sampler2D source,vec3 p){
    const mat3 shear=mat3(.00,.8,.60,-.8,.36,-.48,-.60,-.48,.64);
    vec3 tilted=shear*p*2.15+11.7;
    return .57*slab(source,p)+.29*slab(source,tilted)+.14*slab(source,shear*tilted*2.17);
  }
`;function co(s,t,e,a){if(!e.length)return;let o=Math.max(0,Math.min(3,t.lod|0)),f=t.quality==="eco"||t.style==="toon"||t.style==="stylized"?5:[13,10,7,5][o],p=t.kind==="cataclysm",c=t.element==="Fire",d=["Ice","Water","Air"].includes(t.element),n=["Shadow","Cosmos"].includes(t.element),h=["Metal","Earth"].includes(t.element)&&!p,w=new ut.InstancedBufferGeometry().copy(new ut.PlaneGeometry(2,2)),G=(b,F)=>w.setAttribute(b,new ut.InstancedBufferAttribute(new Float32Array(e.flatMap(F)),4));G("eventAt",({point:b,at:F})=>[...b,F]),G("pulse",({power:b,ground:F},z)=>[Math.sqrt(b),F?1:0,((t.seed||t.id)+z*31.7)%73,p?.32:F?.38:.235]),w.instanceCount=e.length;let M=b=>({value:b}),[v,T,m]=t.colors.map(b=>M(new ut.Color(b))),A={ink:v,mid:T,tip:m,atlas:M(a),phase:M(0),wind:M(new ut.Vector2),curl:M(t.turbulence??1)},S=`
    varying vec3 observer,through;
    varying vec4 state;
    uniform vec2 wind;
    uniform float phase,curl;
  `,k=new ut.ShaderMaterial({transparent:!0,depthWrite:!1,uniforms:A,vertexShader:S+`
      attribute vec4 eventAt,pulse;
      void main(){
        float age=(phase-eventAt.w)/pulse.w;
        if(age<=.0||age>=1.){
          gl_Position=vec4(3.,3.,1.,1.);
          return;
        }
        float travel=1.-exp(-4.2*age);
        float extent=pulse.x*(.12+travel)*${p?"4.46":"2.82"};
        vec3 o=eventAt.xyz;
        o.xz+=wind*(.044+.19*age)*age*age;
        o.y+=extent*(.14*age+.11*pulse.y);
        vec4 mv=modelViewMatrix*vec4(o,1.);
        float scale=length(modelViewMatrix[0].xyz);
        vec3 offset=vec3(position.xy*extent*scale,0.);
        mat3 toLocal=transpose(mat3(modelViewMatrix))/scale;
        float compensation=min(1.59,1.+.82*pow(scale*extent/max(.01,length(mv.xyz)),2.));
        mv.xyz+=compensation*offset;
        observer=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
        observer=(observer-o)/extent;
        through=toLocal*mv.xyz;
        state=vec4(age,pulse.y,pulse.z,o.y/extent);
        gl_Position=projectionMatrix*mv;
      }`,fragmentShader:S+_a+`
      uniform vec3 ink,mid,tip;
      uniform sampler2D atlas;
      float unit(float x){return clamp(x,0.,1.);}
      void main(){
        float age=state.x,earth=state.y;
        vec3 ray=normalize(through);
        // Intersect in characteristic radii. Avoid far-camera cancellation
        // by measuring the closest point instead of subtracting squared terms.
        vec3 radii=vec3(.99,mix(.92,.69+.26*age,earth),.99);
        vec3 ro=observer/radii,rd=normalize(ray/radii);
        float centre=-dot(ro,rd);
        vec3 closest=ro+rd*centre;
        float bound=1.-dot(closest,closest);
        if(bound<=0.)discard;
        float span=sqrt(bound);
        float first=max(-span,-centre);
        float last=span;
        float floorY=-state.w/radii.y;
        if(rd.y>.00001)first=max(first,(floorY-closest.y)/rd.y);
        if(rd.y<-.00001)last=min(last,(floorY-closest.y)/rd.y);
        if(last<=first)discard;
        float stepSize=(last-first)/float(${f});
        float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        float t=first+stepSize*(.18+.64*dither);
        float fuel=exp(-age*${c?"3.15":h?"6.5":"4.25"});
        vec3 total=vec3(0.);
        float trans=1.;
        for(int i=0;i<${f};i++,t+=stepSize){
          vec3 q=closest+rd*t;
          float d=length(q);
          vec3 advect=q*(2.84+age*.82)+vec3(state.z,-age*2.96,age*.36);
          vec2 crossSection=vec2(length(q.xz)-.61,q.y-.077*earth);
          float toroid=length(crossSection);
          float f=slab(atlas,advect*.91);
          vec3 eddy=q*(f-.5)*curl;
          float high=${f>6?"billow(atlas,advect+eddy*2.72)":"slab(atlas,advect*1.53+eddy*2.72)"};
          float n=.46*f+.54*high;
          float chips=slab(atlas,advect*2.19+.67*eddy);
          n+=.21*(chips-.5);
          float rim=.59+.89*(n-.5)-d;
          float front=.19+(n-.5)*.69-toroid;
          float mask=max(rim,mix(-.29,front,earth));
          float mass=smoothstep(-.116,.165,mask)*(1.-smoothstep(.73,1.,d));
          float fire=unit((1.04-.93*d+1.67*(n-.51))*fuel);
          float shell=exp(-abs(mask-.027)*26.)*unit(n+.14);
          float density=(.61+.82*chips)*mass*${h?"3.2":"2.52"}+shell*.79;
          float alpha=1.-exp(-density*stepSize);
          float light=unit(.41-.41*q.x+.46*q.y+(n-.5)*.92);
          vec3 smoke=${h?"mix(vec3(.045,.033,.026),vec3(.334,.261,.181),light)":d?"mix(mid*.31,tip*.67,light)":"mix(ink*.28,mid*.31,light)"};
          vec3 scatter=smoke*(.46+.76*light)+tip*(.048+.34*shell)*light*light;
          vec3 burn=mix(mid,tip,smoothstep(.23,.66,fire))*fire*(1.12+3.6*fire+2.6*shell);
          burn+=mid*shell*pow(max(.0,1.-age),3.)*chips*2.7;
          ${n?"burn*=smoothstep(.19,.62,d);scatter*=.24+shell;":""}
          ${d?"burn+=tip*shell*.34;":""}
          total+=trans*alpha*(scatter+burn);
          trans*=1.-alpha;
        }
        float opacity=(1.-trans)*smoothstep(0.,.048,age)*(1.-smoothstep(.33,1.,age));
        if(opacity<.002)discard;
        vec3 col=total/max(.0001,1.-trans);
        ${t.style==="toon"?"col=floor(col*5.+.45)/5.;":""}
        gl_FragColor=vec4(col,opacity*${t.style==="natural"?".59":p?".92":".82"});
        #include <colorspace_fragment>
      }`}),u=new ut.Mesh(w,k);u.name="Impact front \xB7 volume",u.frustumCulled=!1,u.renderOrder=5,s.add(u);let x=Jn(s,t,e,A,o,p);return(b,F,z)=>{u.visible=e.some(O=>b>O.at&&b<O.at+(p?.32:O.ground?.38:.235)),x.visible=u.visible,A.phase.value=b,A.wind.value.set(F,z)}}function Jn(s,t,e,a,o,l){let f=Math.max(9,Math.round((l?196:74)*Math.sqrt(t.density??1)*(t.quality==="eco"?.49:1))),p=new ut.InstancedBufferGeometry().copy(new ut.PlaneGeometry(2,2,[18,13,9,5][o],1)),c=[],d=[],n=[],h=t.seed>>>0,w=()=>(h=Math.imul(h,1664525)+1013904223>>>0)/4294967296;for(let{point:v,at:T,power:m,ground:A}of e){let S=Math.ceil(f*(.43+.4*m));for(let k=0;k<S;k++)c.push(...v,T),d.push(Math.sqrt(m),A?1:0,(l?.32:A?.38:.235)*(.61+w()*.39),k*2.39996),n.push(w(),w(),w(),w())}for(let[v,T]of[["eventAt",c],["pulse",d],["scatter",n]])p.setAttribute(v,new ut.InstancedBufferAttribute(new Float32Array(T),4));p.instanceCount=c.length/4;let G=new ut.ShaderMaterial({uniforms:a,transparent:!0,side:ut.DoubleSide,depthWrite:!1,forceSinglePass:!0,blending:ut.AdditiveBlending,vertexShader:`
      attribute vec4 eventAt,pulse,scatter;
      uniform float phase,curl;
      uniform vec2 wind;
      varying vec4 traceData;
      void main(){
        float age=(phase-eventAt.w)/pulse.z-scatter.x*.094;
        if(age<.0||age>1.){
          gl_Position=vec4(3.,3.,1.,1.);
          return;
        }
        float tail=pow(scatter.z,4.);
        float d=max(.0,age-uv.x*(.031+.24*tail));
        float a=pulse.w+1.54*scatter.w;
        float slope=mix(-.83+1.77*scatter.y,.06+.93*scatter.y*scatter.y,pulse.y);
        vec3 axis=vec3(cos(a),0.,sin(a))*sqrt(max(.0,1.-slope*slope));
        axis.y=slope;
        float impulse=${l?"7.82":"4.66"}*pulse.x*(.47+.61*scatter.x);
        float force=exp(-2.87*d);
        float drop=${l?"5.83":"3.12"}*(.41+.76*scatter.x);
        vec3 p=eventAt.xyz+axis*impulse*(1.-force);
        p.y-=drop*d*d;
        p.xz+=wind*(.19+.52*scatter.y)*d*d;
        float wobble=sin(7.*d+scatter.w*13.);
        p.xz+=vec2(axis.z,-axis.x)*curl*.44*wobble*d;
        vec3 velocity=axis*(impulse*2.87*force);
        velocity.y-=2.*d*drop;
        vec2 screen=(mat3(modelViewMatrix)*velocity).xy;
        vec2 across=vec2(-screen.y,screen.x)/max(.0001,length(screen));
        float width=(.012+.033*scatter.w*scatter.w)*(1.-age*.71)*(1.12-.76*uv.x);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        mv.xy+=across*width*position.y*length(modelViewMatrix[0].xyz);
        float envelope=smoothstep(.01,.08,age)*(1.-smoothstep(.16,1.,age))*smoothstep(-.04,.077,p.y);
        traceData=vec4(position.y,uv.x,scatter.w,envelope);
        gl_Position=projectionMatrix*mv;
      }`,fragmentShader:`
      uniform vec3 mid,tip;
      varying vec4 traceData;
      void main(){
        float s=traceData.y;
        float width=abs(traceData.x);
        float coverage=.21/(.21+.53*fwidth(width));
        float centre=exp(-width*width*11.);
        float core=(centre*.79+.21*exp(-width*width*3.))*coverage;
        float alpha=core*traceData.w*(1.-smoothstep(.0,.97,s));
        vec3 col=mix(mid,tip,smoothstep(.19,.89,traceData.z+.28*centre)*(1.-s));
        gl_FragColor=vec4(col*(.98+1.58*centre),alpha);
        #include <colorspace_fragment>
      }`}),M=new ut.Mesh(p,G);return M.name="Odpryski \xB7 smugi balistyczne",M.frustumCulled=!1,M.renderOrder=9,s.add(M),M}function $s(s,t){let e=t.variant??(t.id||1981)-1981,a=Math.floor(e/10),o=e%10,l=a>=16,f=a>=25,p=f&&o===9,c=["natural","cinematic","stylized","toon"].indexOf(t.style),d=c===0,n=c===1,h=c===2,w=c===3,{sin:G,cos:M,hypot:v,sqrt:T,max:m,min:A,pow:S,imul:k,PI:u}=Math,x=2*u,b=(t.seed??t.id??0)>>>0,F=()=>(b=k(1664525,b)+1013904223>>>0)/4294967296,z=(Q,ce)=>Q+(ce-Q)*F(),O=t.colors.map(Q=>new na.Color(Q)),ie=t.duration||2,ae=t.turbulence??1,N=(t.density??1)*(t.quality==="eco"?.49:t.quality==="ultra"?1.35:1),W=[1,.82,.59,.405][t.lod]??1,U=o===1||o===4||o===7||o===9?-1:1,E=[1,.94,1.065,1.02,.92,1,.98,.89,1.05,1.1][o]*(d?.91:1),oe=[1,1.07,.95,.91,1.03,1.08,.96,1.03,.96,1.01][o],X=([Q,ce,ge])=>[Q*U*E,m(.035,ce*oe),ge+(o===1?Q*.12:o===5?-.14*Q:0)],R=Object.fromEntries(Object.entries({shade:O[0],hue:O[1],hot:O[2],clock:0,tempo:ie,breeze:new na.Vector2,blast:ae,mode:Math.max(0,c),arcFlash:l?1:0,eclipse:p?1:0,variant:o}).map(([Q,ce])=>[Q,{value:ce}])),Z=`
    uniform vec3 shade,hue,hot;
    uniform float clock,tempo,blast,mode,arcFlash,eclipse,variant;
    uniform vec2 breeze;
    const float tau=6.28318530718;
    float sat(float a){return clamp(a,0.,1.);}
    float sq(float x){return x*x;}
    float hash(vec2 p){
      vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
      v+=dot(v,v.yzx+23.17);return fract((v.x+v.z)*v.y);
    }
    float grain(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    float fb(vec2 p){return .54*grain(p)+.28*grain(p*2.08+3.)+.18*grain(p*4.3);}
    mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    float gate(){return smoothstep(0.,.017,clock)*(1.-smoothstep(.88,1.,clock));}
  `,D=(Q,ce,ge,we,Me,Te,qe={})=>{if(!ge.length)return;let Pe=new na.BufferGeometry;for(let[We,[ze,ke]]of Object.entries(ce))Pe.setAttribute(We,new na.Float32BufferAttribute(ze,ke));Pe.setIndex(ge);let Ve=new na.ShaderMaterial({uniforms:R,transparent:!0,side:na.DoubleSide,depthWrite:!1,forceSinglePass:!0,vertexShader:Z+Me,fragmentShader:Z+Te.replace(/END/g,`
#include <colorspace_fragment>
`),...qe}),_e=new na.Mesh(Pe,Ve);_e.name=Q,_e.renderOrder=we,_e.frustumCulled=!1,s.add(_e)},_={p:[],dir:[],uv:[],span:[],info:[],i:[]},B={p:[],uv:[],vel:[],span:[],info:[],i:[]},i=[0,2.14,0],r=[0,.09,.08],C={p:[],v:[],s:[],b:[],i:[]};function g(Q,ce,ge,we,Me,Te,qe=1){let Pe=B.p.length/3,Ve=F(),_e=F();if(Me===2&&(n||d)){let We=C.p.length/3,ke=[[.13,o===4?2.16:1.04+Ve*.84,.15],[1,-.14,.42],[.43,.17,-.87],[-.81,.03,-.21],[-.33,-.77,.16]];for(let se of ke)C.p.push(...Q),C.v.push(...ce),C.s.push(ge,we,Te,Ve),C.b.push(...se);for(let se of[0,1,2,0,2,3,0,3,1,4,1,3,4,3,2,4,2,1])C.i.push(We+se);return}for(let[We,ze]of[[-1,-1],[1,-1],[1,1],[-1,1]])B.p.push(...Q),B.uv.push(We,ze),B.vel.push(...ce),B.span.push(ge,we,Me,Te),B.info.push(Ve,_e,qe,j);B.i.push(Pe,Pe+1,Pe+2,Pe,Pe+2,Pe+3)}let Y=[],j=F();function P(Q,ce=i,ge=1,we=[0,0,0],Me=ce[1]<.35){let Te=X(ce),qe=ge>1.18;Y.push({at:Q,point:Te,power:ge,ground:Me});let Pe=ge*(d?.82:w?1.13:1);g([Te[0],m(.24,Te[1]),Te[2]],[0,0,0],Q-.015,.168,4,.83*Pe,ge),g([Te[0],m(.25,Te[1]),Te[2]],[0,0,0],Q-.012,.245,6,.82*Pe,1);let Ve=o===3&&!l,_e=N*ge*(d?.72:h?.76:w?.42:1.04),We=[1,1.1,1,1.22,.97,.94,1.3,1,.94,1.1][o];for(let ke=0;ke<Math.ceil((l?79:98)*_e);ke++){let se=F()*x,ye=S(F(),.71),K=z(Me?.09:-.83,1),pe=T(m(0,1-K*K)),te=(1.34+5.51*ye)*T(ge),J=[M(se)*pe*te+we[0]*2.62*U,K*te+we[1]*2.36+(Me?1.46:1.12),G(se)*pe*te*.69+we[2]],re=Q+S(F(),3)*.061,he=z(.14,.41)*We;g(Te,J,re,he,0,z(.009,.029)*(w?1.58:1),z(.7,1.37))}for(let ke=0;ke<Math.ceil((Me?20:7)*_e*(Ve?1.57:1));ke++){let se=x*F(),ye=z(1.3,4)*ge,K=Me?z(1.1,5.3):z(.6,2.7),pe=z(.026,.093)*ge*(Ve?1.32:1);g(Te,[M(se)*ye+we[0]*U,K,G(se)*ye*.63],Q+z(0,.058),z(.25,.55),2,pe,z(.63,1.09))}let ze=Me?25:l?7:13;for(let ke=0;ke<Math.ceil(ze*m(.5,_e));ke++){let se=x*F(),ye=z(.82,3.8)*T(ge);g(Te,[M(se)*ye+we[0]*U,Me?z(.41,2.1):z(-.6,.93),G(se)*ye*.85],Q+z(-.01,.082),z(.25,.59),1,z(.31,.77)*(Ve?1.22:1)*Pe,Me?1:.64)}if(l||qe||Me)for(let ke=0;ke<(l?2:1);ke++)g(Te,[0,0,0],Q+ke*.062,Me?.32:.26,Me?5:7,Pe*(ke?1.18:1.64),1);if(Me&&ge>.66){let ke=3+Math.floor(6*ge);for(let se=0;se<ke;se++){let ye=x*se/ke+z(-.14,.14),K=z(.74,1.96)*T(ge);$(Q,.102,.016+ge*.027,pe=>{let te=K*pe,J=ye+.15*G(16*pe+2.6*se);return[ce[0]+te*M(J),.038,ce[2]+te*G(J)]},3,.47,0,12)}}if(qe&&l||f||w){let ke=w?17:11;for(let se=0;se<ke;se++){let ye=x*(se+F()*.44)/ke,K=z(.67,1.96)*ge;$(Q-.001,.105,z(.018,.054)*(w?1.63:1),pe=>{let te=(.16+.84*pe)*K;return[ce[0]+M(ye)*te,ce[1]+(Me?Math.abs(G(ye)):G(ye))*te,ce[2]+.16*pe]},2,.17,0,5)}}if(o===9&&(g([Te[0],Te[1],Te[2]+.09],[0,0,0],Q+.118,.13,4,.71*ge),g(Te,[0,0,0],Q+.12,.27,7,1.21*ge)),o===4||o===0&&l)for(let ke=0;ke<10;ke++){let se=z(.16,2.96),ye=z(.81,1.42)*ge;$(Q,.12,ke%2?.054:.025,K=>[ce[0]+ye*K*M(se),ce[1]+1.25*ye*K*G(se),ce[2]+.33*K],2,.28,0,4)}}function V(Q,ce,ge,we=1){let Me=X(Q);g(Me,[0,0,0],ce,m(.061,ge-ce),8,we);for(let Te=0;Te<Math.ceil((l?57:22)*N);Te++){let qe=F()*x,Pe=z(.52,1.91)*we,Ve=F();g(Me,[M(qe)*Pe,G(qe)*Pe,z(-1,1)*we],ce+Ve*(ge-ce)*.55,(1-.48*Ve)*(ge-ce),3,z(.012,.036)*(w?1.42:1))}}function $(Q,ce,ge,we,Me=0,Te=0,qe=0,Pe=42){let Ve=F(),_e=Te||(l?.312:.218)*(d?.66:w?1.02:1.15),We=Me===0||Me===4,ke=m(4,Math.round(Pe*(We?w?1:1.55:Me===5?1:.95)*W)),se=null;for(let ye=0;ye<=ke;ye++){let K=ye/ke,pe=m(0,G(u*K)),te=we(K),J=G(21*K+Ve*17)*.011*pe*ae,re=X(te);if(Me===1||Me===5){let Ce=(Me===5?.13:.041)*ae,$e=(Me===5?z(-1,1):G(K*13+Ve*26))*Ce,Le=qe*(.69+.45*G(5.2*K+Ve*8)),De=o===7?4:1;re[0]+=pe*($e+.09*qe*M(K*6*De+Ve)),re[1]+=pe*($e+Le*M(K*4*De+Ve*6)),re[2]+=pe*Le*G(K*4*De+Ve*6)}if(We){let Ce=G(K*73+Ve*31)+.44*G(K*153+Ve*6),$e=G(K*x+Ve*9),Le=[.21,.49,.42,.94,.33,.23,.44,.73,.81,.56][o];re[2]+=J+pe*(Le*$e+.15*Ce*ae),(o===4||o===6||o===1&&l)&&(re[1]+=.12*Ce*pe*ae),(o===3||o===8)&&(re[1]+=.37*pe*$e)}let he=X(we(m(0,K-.003))),de=X(we(A(1,K+.003))),me=de[0]-he[0],ve=de[1]-he[1],xe=de[2]-he[2],be=m(1e-5,v(me,ve,xe)),Se=ge*(Me===3?1:d?.68:n?1:h?1.22:1.31),Ae=[.94,.68,1.52,1.84,.93,.87,.61,1.11,1.74,1.26][o],je=1+.13*G(K*41+Ve*19)+.066*M(K*87+Ve),Be=Me===3?1-.91*K:S(pe,w?.73:h?.86:.62)*Ae*je,Ie=_.p.length/3;for(let Ce of[-1,1])_.p.push(...re),_.dir.push(me/be,ve/be,xe/be),_.uv.push(K,Ce),_.span.push(Q,ce,_e,Se*Be),_.info.push(Ve,Me,1,qe);se!==null&&_.i.push(se,se+1,Ie,se+1,Ie+1,Ie),se=Ie}}function q(Q,ce,ge,we,Me=!1){let Te=ge*(l?1.12:1)*(Me?1.16:1),qe=(w?.78:h?1.09:d?.9:1)*ce;$(Q,qe,Te,we,Me?4:0,Me?.378:0,0,Me?64:44);let Pe=d||w?2:h?4:Math.min(7,3+Math.round(N*1.72));for(let _e=0;_e<Pe;_e++){let We=(_e%2===0?1:-1)*z(.58,1.48)*Te,ze=o===6&&_e%2?5:1;$(Q+z(-.02,.043),qe*z(.85,1.22),Te*z(.026,.12),we,ze,z(.083,.24),We,29)}if(([5,8,7].includes(o)||f&&Me)&&$(Q+(o===8?.064:.031),qe*(o===8?1.23:.86),Te*(o===8?.47:.21),We=>{let ze=we(We),ke=(o===7?G(x*We*3):1)*Te*1.34;return[ze[0]-.12,ze[1]+ke,ze[2]-.26]},1,.24,o===7?.46:.12,36),o===6||o===1&&l)for(let _e=0;_e<2;_e++)$(Q+_e*.035,qe,.029,we,5,.175,(_e?1:-1)*.31,46);let Ve=Math.ceil((w?7:n?38:d?14:22)*N*(Me?1.48:1));for(let _e=0;_e<Ve;_e++){let We=F(),ze=X(we(We)),ke=X(we(A(1,We+.007))),se=ke[0]-ze[0],ye=ke[1]-ze[1],K=ke[2]-ze[2],pe=z(.4,2.77)/m(1e-4,v(se,ye,K)),te=Q+qe*We+z(0,.05),J=o===2?z(1.22,3.6):z(-.26,1.37);g(ze,[pe*se+z(-.81,.81),ye*pe+J,K*pe+z(-.73,.73)],te,z(.12,.33),0,z(.009,.023)*(w?1.94:1),.76),_e%4===0&&!w&&g(ze,[pe*se*.4,J*.48,pe*K*.4],te,z(.16,.33),1,z(.17,.4),o===2?.82:.41)}}let L=(Q,ce,ge)=>we=>Q.map((Me,Te)=>Me*(1-we)**2+2*we*(1-we)*ce[Te]+we*we*ge[Te]);_s(a,{hit:P,cut:q,charge:V,trace:$,shower:(Q,ce=i,ge=12)=>{for(let we=0;we<ge;we++){let Me=x*(F()+we)/ge,Te=1.46+1.75*F(),qe=M(Me)*Te,Pe=G(Me)*Te,Ve=z(-1.25,1.25);$(Q+.041*F(),z(.075,.143),z(.013,.062),_e=>[ce[0]+qe*_e,ce[1]+Pe*_e,ce[2]+Ve*_e],2,.212,0,9)}},quad:L,round:(Q,ce,ge,we,Me,Te,qe,Pe)=>q(Q,ce,Pe,Ve=>{let _e=ge+(we-ge)*Ve;return[qe*G(_e),Me+Te*Ve+.31*M(_e),qe*.62*M(_e)]}),swing:(Q=.12,ce=1)=>q(Q,.22,.38*ce,L([-1.83,4.46,-.84],[2.28,4.19,.76],[0,.09,.08]),!0),slash:(Q,ce,ge,we,Me,Te=.23,qe=.49)=>q(Q,ce,Te,Pe=>[ge*(2*Pe-1),2.21+we*(2*Pe-1)+qe*G(u*Pe),Me+1.15*G(u*Pe)]),lunge:(Q,ce,ge=1,we=1)=>q(Q,.134,.18*ge,L([-2.8*we,ce,-1.31],[.05,ce+.18,0],[2.51*we,ce+.09,1.08])),crescent:(Q,ce,ge,we,Me,Te=0)=>q(Q,.15,Me,qe=>{let Pe=(qe-.5)*u*1.23;return[we+ge*ce*(M(Pe)-.41)+Te*G(Pe),2.44+ce*G(Pe),.45-.77*M(Pe)]},!0),leap:(Q,ce,ge,we)=>q(Q,ce,.226,Me=>{let Te=Me*x*1.83+we,qe=1.09+G(Me*u)*.91;return[qe*M(Te),.25+ge*Me,qe*.79*G(Te)]})}),D("Ostrze i smugi",{position:[_.p,3],tangent3:[_.dir,3],uv:[_.uv,2],span:[_.span,4],info:[_.info,4]},_.i,7,`
    attribute vec3 tangent3;
    attribute vec4 span,info;
    varying vec4 v,l;
    void main(){
      float t=clock-span.x;
      float age=(t-span.y*uv.x)/span.z;
      float f=sat(age);
      vec3 p=position;
      if(info.y!=3.){
        p.xz+=breeze*sq(f)*.027;
        p.y+=f*.082;
      }
      vec4 mv=modelViewMatrix*vec4(p,1.);
      vec3 along=normalize(mat3(modelViewMatrix)*tangent3);
      vec2 side=vec2(-along.y,along.x);
      float drift=sin(uv.x*13.+info.x*9.+clock*11.);
      float trail=1.-.49*f;
      float ww=span.w*uv.y*trail*(1.+.061*drift*blast);
      mv.xy+=side/max(.002,length(side))*ww*length(modelViewMatrix[0].xyz);
      v=vec4(uv,age,info.x);
      l=vec4(info.y,t,span.y,span.w);
      gl_Position=projectionMatrix*mv;
      if(t<-.012||t>span.y+span.z+.017)gl_Position=vec4(3.,3.,1.,1.);
    }`,`
    varying vec4 v,l;
    void main(){
      float q=v.x,x=v.y,age=v.z,seed=v.w,role=floor(l.x+.5);
      if(age<-.038||age>1.) discard;
      float a=smoothstep(-.037,.004,age)*(1.-smoothstep(.24,1.,age))*gate();
      float tip=1.-smoothstep(.0,.14,abs(age));
      vec2 coord=vec2(8.*q-clock*6.,x*2.7+seed*44.);
      float n=grain(coord);
      if(role==3.){
        float w=abs(x+(.5-n)*.46);
        float ember=exp(-19.*w*w);
        vec3 col=mix(vec3(.006,.004,.004),hue*1.14,ember*(1.-smoothstep(.01,.56,age)));
        gl_FragColor=vec4(col,a*(1.-smoothstep(.22,.97,w)));END
        return;
      }
      float core=role==0.||role==4.?1.:0.;
      float power=role==4.?1.21:1.;
      float warp=(n-.5)*.136;
      float band=abs(x+warp*blast);
      float grainy=grain(coord*vec2(1.13,3.8));
      ${W>.6?"grainy+=grain(coord*vec2(2.2,9.3))*.37;":"grainy+=.19;"}
      vec3 c;
      float alpha;
      if(mode<.5){
        float trail=smoothstep(.22,.89,grainy+.38*(1.-band));
        float glare=exp(-5.3*band);
        vec3 tint=mix(hue,vec3(.86,.91,.98),.54);
        c=mix(tint,hot,glare)*(.73+.23*tip);
        alpha=(1.-smoothstep(.06,.98,band))*trail*(.51+.39*glare);
      }else if(mode<1.5){
        float filament=exp(-17.*abs(x+.16+warp));
        float caustic=exp(-6.*band);
        float loose=smoothstep(.19,.89,grainy);
        float wake=caustic+filament+.32*tip;
        vec3 color=mix(shade,hue,.44+.44*loose);
        c=mix(color,hot,sat(wake*.72));
        c*=.81+1.98*wake+.54*grainy+1.69*tip;
        alpha=(1.-smoothstep(.13+.11*loose,.88+.1*n,band))*(.46+.47*loose+.42*wake);
        if(core>.5){
          float etch=abs(x-.52+.17*grainy);
          c+=hue*(.68+tip)*exp(-23.*etch);
          alpha+=.52*exp(-19.*etch);
        }
      }else if(mode<2.5){
        float brush=n*.19+grainy*.153;
        float bristles=smoothstep(.41,.72,grainy+sin(18.*x+.61*n)*.09);
        c=mix(shade,hue,smoothstep(.18,.93,1.-band+.33*brush));
        c=mix(c,hot,smoothstep(.56,.82,1.-band+brush*.5));
        alpha=(1.-smoothstep(.49+brush,.69+brush,band))*(.63+.37*bristles);
      }else{
        band=abs(x+.16*step(.61,n)*sin(q*14.));
        float aa=min(.062,max(.009,fwidth(band)));
        c=mix(shade,hue,1.-smoothstep(.57,.57+aa,band));
        c=mix(c,hot,1.-smoothstep(.19,.19+aa,abs(x+.07)));
        alpha=1.-smoothstep(.84,.84+aa,band);
      }
      // A broken leading edge, dragged pigment and a hairline reflection
      // run at different speeds along the blade. Filter subpixel lines.
      if(core>.5&&mode<2.5&&eclipse<.5){
        float u=q*5.2-clock*4.8+seed*11.;
        float curved=x+.15*(n-.5)+.086*sin(q*9.+clock*2.);
        float aa=clamp(fwidth(curved),.009,.41);
        float glint=1.-smoothstep(.006,.029+aa,abs(curved-.61));
        float stria=sin(curved*34.+2.1*grainy+u*.86)*.5+.5;
        float fiber=smoothstep(.74,.97,stria)*smoothstep(.23,.71,grainy);
        float edgeLight=glint*.041/(.041+aa)+.36*fiber*(1.-smoothstep(.62,.95,band));
        c+=mix(hue,hot,.76)*edgeLight*(mode<.5?.6:1.41)*(1.+tip);
        c*=.81+.22*grainy+.11*stria;
        alpha=sat(alpha*(.92+.11*fiber)+glint*.21*(1.-fwidth(q)));
        // A narrow displaced shadow separates specular threads from
        // the outer edge, including in bright exposures.
        float shadow=exp(-abs(curved+.43+.096*grainy)*23.);
        float groove=exp(-abs(curved-.14+.057*stria)*29.);
        c*=1.-.52*shadow;
        c+=hot*groove*.76;
        alpha=sat(alpha+.17*groove);
        float bleed=exp(-abs(curved+.68)*11.)*grainy;
        alpha+=bleed*.23;
      }
      if(core<.5){
        c=mix(hue,hot,(.41+.37*n)*(1.-.91*eclipse))*(mode==1.?1.89:1.);
        alpha=(1.-smoothstep(.13,1.,band))*(role==2.?1.:.77);
      }else if(eclipse>.5){
        float shadow=abs(x+.12)+.074*grainy;
        c=mix(shade*.44,hue*(mode==1.?3.:1.),1.-smoothstep(.12,.34,shadow));
        c+=hot*exp(-42.*abs(x+.14))*(mode==1.?2.:.62);
        c+=hue*exp(-21.*abs(shadow-.82))*(mode==1.?1.4:.6);
        alpha=1.-smoothstep(.74,.97,shadow);
      }
      if(mode==3.)a=step(.24,a)*(.83+.17*step(.61,a));
      if(role==5.)c+=hot*.78;
      if(core>.5&&mode<2.5){
        float nick=x+.24*(grainy-.5);
        float wire=exp(-49.*abs(abs(nick)-.68))+.64*exp(-61.*abs(nick-.19));
        float channel=smoothstep(.23,.81,abs(nick));
        if(variant==3.||variant==8.||variant==9.){
          c=mix(shade*.28,hue,channel)*(.61+grainy)+hot*(wire*1.76+tip*.34);
          alpha*=.74+.26*grainy;
        }else if(variant==2.){
          c=mix(shade,hue,smoothstep(.19,.62,grainy))+hot*(.46*wire+tip);
          alpha*=smoothstep(.21,.56,grainy+.16*(1.-band));
        }else if(variant==4.||variant==6.){
          alpha*=.42+.58*step(.39,grainy);c+=hot*wire*1.31;
        }else{
          c*=.53+.47*channel;c+=hot*wire;
        }
      }
      gl_FragColor=vec4(c*power,sat(a*alpha));END
    }`),D("Shards",{position:[C.p,3],launch:[C.v,3],timing:[C.s,4],corner:[C.b,3]},C.i,8,`
    attribute vec3 launch,corner;
    attribute vec4 timing;
    varying vec3 vPos;
    varying vec2 vLife;
    void main(){
      float t=(clock-timing.x)/timing.y,u=sat(t),dt=u*timing.y*tempo;
      float s=timing.z*(1.-smoothstep(.72,1.,u)),phase=timing.w;
      float g=15.,h=max(.001,position.y);
      float impact=(launch.y+sqrt(sq(launch.y)+2.*g*h))/g;
      float after=max(0.,dt-impact);
      vec3 p=position;
      p.xz+=launch.xz*(min(dt,impact)*(1.-.19*min(dt,impact))+.26*after);
      p.y+=launch.y*dt-.5*g*dt*dt;
      if(after>0.)p.y=max(.0,after*((g*impact-launch.y)*.31-.5*g*after));
      p.y+=s*.64;
      p.xz+=breeze*.018*sq(dt);
      float roll=tau*phase+(dt-.84*after)*(6.43+phase*11.3);
      vec3 q=corner;
      q.xy=rot(roll)*q.xy;
      q.yz=rot(roll*.739)*q.yz;
      vPos=p+s*q;
      vLife=vec2(phase,u);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(vPos,1.);
      if(t<0.||t>1.)gl_Position=vec4(3.,3.,1.,1.);
    }`,`
    varying vec3 vPos;
    varying vec2 vLife;
    void main(){
      vec3 n=normalize(cross(dFdx(vPos),dFdy(vPos)));
      vec3 v=normalize(cameraPosition-vPos);
      float sun=sat(dot(n,normalize(vec3(-.72,1.,.51))));
      float rim=pow(sat(1.-dot(n,v)),2.);
      float spark=pow(sat(1.-vLife.y),2.3);
      vec3 stone=mix(vec3(.017,.016,.018),vec3(.18,.15,.13),.71*sun+.29*vLife.x);
      vec3 shard=mix(shade,hue,.19+.61*sun)+hot*rim*.53;
      vec3 c=arcFlash>.5||variant==4.?shard:stone;
      c+=hue*spark*(.22+rim*.98);
      gl_FragColor=vec4(c,gate());END
    }`),D("Recoil, debris and pressure wave",{position:[B.p,3],velocity:[B.vel,3],uv:[B.uv,2],span:[B.span,4],info:[B.info,4]},B.i,6,`
    attribute vec3 velocity;
    attribute vec4 span,info;
    varying vec4 v,l;
    void main(){
      float t=(clock-span.x)/span.y,u=sat(t),kind=span.z,sz=span.w;
      float dt=u*span.y*tempo;
      float k=info.x,phase=info.y,alpha=1.-smoothstep(.47,1.,u);
      float a=k*tau;
      vec3 p=position,vel=velocity;
      vec2 px=uv*sz;
      vec3 q=vec3(0.);
      if(kind<.5||kind==2.){
        float gravity=kind==2.?14.6:8.;
        float age=dt*(1.-.24*u);
        p+=vel*age;
        p.y-=.5*gravity*dt*dt;
        vel.y-=gravity*dt;
        p.xz+=breeze*sq(dt)*(kind==2.?.024:.143);
        if(p.y<.021){
          p.y=.028+min(.26,-.26*p.y);
          vel.y=abs(vel.y)*.27;
          alpha*=.48;
        }
        if(variant==3.&&arcFlash>.5){
          p.xz=rot(dt*1.88)*p.xz;
          p.y+=dt*dt*2.7;
        }
        if(kind==2.)px=rot(a+dt*(6.+13.*phase))*uv*sz*vec2(.78,1.3);
      }else if(kind==1.){
        p+=vel*dt*(1.-.46*u);
        p.y=max(.048,p.y+.54*dt*dt);
        p.xz+=breeze*.2*dt*dt;
        px=rot(a+u*(phase-.5)*2.)*px*(.29+1.1*u);
        alpha*=smoothstep(.0,.16,u);
      }else if(kind==3.){
        p+=vel*sq(1.-u);
        p.xz+=.033*breeze*(1.-u);
        vel=-vel*2.;
        alpha=sin(3.141593*u);
      }else if(kind==4.){
        px*=1.24-.72*u;
        alpha*=1.-smoothstep(.14,.83,u);
      }else if(kind==5.||kind==7.){
        float r=sz*(1.-pow(1.-u,2.4));
        if(kind==5.)q=vec3(uv.x*r,.007,uv.y*r);
        px=kind==5.?vec2(.0):uv*r;
        alpha*=smoothstep(.0,.07,u);
      }else if(kind==6.){
        px=rot((phase-.5)*.23)*(px*vec2(2.43,.151));
      }else{
        px*=.43+.64*u;
        alpha=sin(3.141593*u);
      }
      vec4 mv=modelViewMatrix*vec4(p+q,1.);
      if(kind==0.||kind==3.){
        vec2 speed=(mat3(modelViewMatrix)*vel).xy;
        float L=length(speed);
        vec2 dir=speed/max(L,.001);
        float len=sz*(1.+min(10.,1.24*L))*(1.-.69*u);
        px=dir*uv.x*len+vec2(-dir.y,dir.x)*uv.y*sz*(1.-.42*u);
      }
      mv.xy+=px*length(modelViewMatrix[0].xyz);
      v=vec4(uv,u,kind);
      l=vec4(k,phase,alpha*info.z*gate(),dt);
      gl_Position=projectionMatrix*mv;
      if(t<0.||t>1.)gl_Position=vec4(3.,3.,1.,1.);
    }`,`
    varying vec4 v,l;
    void main(){
      vec2 p=v.xy;
      float u=v.z,kind=floor(v.w+.5),k=l.x,phase=l.y,a=l.z,d=length(p);
      vec3 col=vec3(.0);
      if(kind==0.||kind==3.){
        float streak=length(vec2(p.x-clamp(p.x,-.54,.48),p.y));
        float core=1.-smoothstep(.0,.49,streak);
        vec3 tone=arcFlash>.5?hue:mix(hue,vec3(1.,.51,.116),.53);
        col=mix(tone,hot,.35+.65*core);
        col*=mode==1.?1.59+2.86*core:1.;
        a*=mode==3.?1.-step(.89,abs(p.x)+abs(p.y)):1.-smoothstep(.04,1.,d);
        a*=.84+.16*cos(clock*47.+k*71.);
      }else if(kind==1.){
        if(d>1.)discard;
        float n=fb(3.13*p+vec2(k*67.,u*.71));
        float strength=sat(.78-d+(n-.42)*.83);
        if(mode==3.)strength=.53*step(.31,strength);
        if(mode==2.)strength=smoothstep(.13,.74,strength);
        vec3 dust=mix(vec3(.073,.057,.044),vec3(.316,.252,.197),n);
        vec3 energy=mix(shade*.76,hue,n*n*.43);
        col=mix(dust,energy,.19+.76*arcFlash);
        if(variant==2.)col+=hue*strength*sq(1.-u)*1.6;
        a*=strength*(mode==1.?.84:.68);
      }else if(kind==2.){
        float chisel=abs(p.y+p.x*.18)+.42*abs(p.x);
        if(chisel>.94||abs(p.x+.14*p.y)>.78)discard;
        float light=.48+.51*abs(sin(k*35.+u*12.));
        float face=step(-.25,p.x+p.y*.57);
        col=mix(vec3(.031,.026,.022),vec3(.24,.194,.151),light*face);
        col+=hue*step(.66,chisel)*sq(1.-u);
        if(arcFlash>.5||variant==4.)col=mix(shade,hue,.22+.61*light*face)+hot*.62*step(.77,chisel);
        if(mode==3.&&chisel>.68)col=shade*.31;
      }else if(kind==5.||kind==7.){
        float n=grain(vec2(atan(p.y,p.x)*4.7,k*33.));
        vec2 axis=p/max(d,.001);
        float erosion=fb(axis*4.73+vec2(k*27.,u*2.13));
        float veil=grain(axis*19.+p*11.41+4.57*erosion);
        float ring=abs(d-.78+.13*(erosion-.5)+.063*(veil-.5));
        float w=.021+.16*(1.-u);
        float detail=1.-smoothstep(.0,.008+fwidth(d),abs(ring-.069-.095*(1.-u)));
        float lace=exp(-abs(ring-.047*erosion)*77.)*veil;
        a*=sat(1.-smoothstep(.0,w,ring)+detail*.54*smoothstep(.14,.83,n)+lace*.64);
        a*=smoothstep(.13,.64,.33*veil+.67*erosion);
        col=mix(hue,hot,.31+u*.36+detail*.29);
        if(arcFlash<.5){col=mix(col,vec3(.41,.35,.29),.72);a*=.56;}
        if(mode==1.)col*=1.03+.69*lace;
      }else{
        float center=exp(-d*(kind==6.?6.5:5.7));
        float radial=1.-smoothstep(.0,1.,d);
        float star=pow(sat(1.-abs(p.x*p.y)*14.-d*.96),4.);
        col=mix(hue,hot,sat(center*3.+star))*((mode==1.)?2.+9.*center:1.);
        a*=mode==3.?step(.13,star+center):sat(.33*radial+2.18*center+star);
      }
      if(a<.003)discard;
      gl_FragColor=vec4(col,sat(a));END
    }`);let H=co(s,t,Y,ga(F));return(Q,ce=0,ge=0)=>{H?.(Q/ie,ce,ge),s.visible=Q>=0&&Q<ie,R.clock.value=m(0,A(Q/ie,1)),R.breeze.value.set(ce,ge)}}function Ls(s){let t=s.variant??s.id-1981,e=[],a=[1,4,7,9].includes(t%10)?-1:1;return _s(Math.floor(t/10),{hit(o,l,f=1,p=[0,0,0],c=l[1]<.35){let d=a*(p[0]||Math.max(-1,Math.min(1,l[0]/3))),n=c?-1:p[1]||0;e.push({at:o,power:f,ground:c,x:d,y:n}),t%10===9&&f>=1&&e.push({at:o+.118,power:f*.46,ground:!1,x:-d,y:-n})}}),e}function _s(s,t){let e=()=>{},{hit:a,cut:o=e,charge:l=e,trace:f=e,shower:p=e,quad:c=e,round:d=e,swing:n=e,slash:h=e,lunge:w=e,crescent:G=e,leap:M=e}=t,{PI:v,cos:T,sin:m}=Math,A=2*v,S=[0,2.14,0],k=[0,.09,.08];switch(s){case 0:l([-1.83,4.46,-.84],0,.15,.65),n(),a(.336,k,1.53,[.11,0,.6]);break;case 1:d(.043,.236,-1.67,1.67,2.52,-.72,2.89,.36),a(.179,S,.87,[1,0,0]),d(.319,.182,1.8,-1.67,1.44,-1.21,2.64,.27),a(.49,[-2.49,.18,0],.86,[-1,0,0]);break;case 2:h(.025,.107,-1.2,-.53,0,.117,.18),a(.131,S,.55,[-1,0,0]),o(.18,.212,.27,c([-.95,.36,-.17],[.13,1.29,1.13],[1.68,3.98,-.38])),a(.289,S,.91,[.49,.78,0]);break;case 3:o(.05,.17,.27,c([-.79,4.16,-.52],[.45,3.06,1.2],k)),a(.211,k,.86),o(.209,.145,.18,c([0,.09,.12],[1.13,2.97,.94],[.74,3.01,.12])),o(.376,.15,.42,c([.74,3.01,.12],[-.83,2.51,.64],k),!0),a(.521,k,1.68);break;case 4:for(let u=0;u<3;u++){let x=u*.147+.033;o(x,.123,u===2?.23:.12,c([-2.96,u===0?1.18:u===1?3.11:2.18,-1.3],[.23,1.96,.14],[1.75,2.13,.77]),u===2),a(x+.118,[1.75,2.13,.77],.51+u*.21,[1,0,0])}break;case 5:h(.054,.16,2.13,-1.24,0,.221,-.22),a(.133,S,.81,[.76,.34,0]),h(.237,.164,-2.36,-1.71,.15,.26,.4),a(.319,[0,2.53,.1],1.01,[-.74,.35,0]);break;case 6:for(let u=0;u<4;u++){let x=u*.77-2.36;o(.03+u*.076,.14,.12+.048*u,b=>[x+m(v*b)*1.01,.43+2.55*b,T(b*v)*1.27])}a(.337,[.96,1.68,.21],1.17,[1,0,0]),a(.399,[1.25,.1,.2],1.05,[.67,0,0]);break;case 7:o(.044,.27,.235,u=>[2.26*m(u*v*1.55),2.43+1.4*T(u*v*1.55),.64-u*1.72]),o(.32,.147,.258,c([-2.22,2.66,-1.04],[.55,.18,.49],[1.2,2.34,.63])),a(.43,[.88,1.86,.34],.93);break;case 8:a(.05,[-2.07,.05,-.56],.65),o(.047,.23,.157,c([-2.07,.17,-.59],[-3.16,4.93,.75],[.69,4.67,.17])),o(.31,.168,.34,c([.69,4.67,.17],[2.17,4.3,.73],[.71,.079,.26]),!0),a(.475,[.71,.079,.26],1.33);break;case 9:for(let u=0;u<4;u++){let x=1.44+u*.38,b=u%2?1:-1,F=.022+u*.112;o(F,.11,.11,c([-1.52*b,x-.5,.36],[.01,x+.18,1.05],[1.56*b,x+.25,-.37])),a(F+.06,[.23,x,.85],.42,[b,0,0])}w(.478,2.25,.78),a(.57,[1.48,2.19,.65],.69);break;case 10:h(.048,.15,2.23,-.83,0,.21,.03),h(.06,.099,-1.42,-.93,.38,.175,.1),a(.146,S,1.06,[-.2,1,0]),n(.306,1.03),a(.52,k,1.22);break;case 11:d(.014,.274,-2.54,3.76,1.41,1.73,2.74,.22),d(.283,.291,3.76,10.43,3.14,-2.86,3.14,.36),a(.399,[0,2.21,1.25],.89,[1,0,0]),a(.56,[-2.26,.09,-.59],1.19);break;case 12:o(.022,.234,.14,c([-2.72,.13,.62],[-.27,.1,.53],[.44,.15,.04])),a(.21,[.05,.12,.17],.81,[1,0,0]),o(.24,.215,.257,c([.35,.17,.19],[2.42,1.75,.71],[.38,3.41,0])),a(.379,[1.38,2.18,.27],.84,[0,.64,0]);break;case 13:for(let u=0;u<4;u++)a(.061+.073*u,[-2.48+.66*u,.09,-.12],.39,[-.93,0,0]);o(.022,.287,.138,c([-2.75,.13,-.41],[-1.85,.04,.48],[0,.09,.08])),o(.296,.203,.36,c(k,[2.72,1.41,.84],[1.77,4.56,-.52]),!0),a(.411,[1.63,2.23,.29],1.06,[.71,.94,0]);break;case 14:for(let u=0;u<3;u++){let x=u*1.05-.96,b=.035+u*.134;o(b,.169,.087,c([-3.37,3.76+u*.49,-1.2],[x-1,2.68,.04],[x,.07,.53])),a(b+.162,[x,.07,.53],.7+u*.15,[.83,0,0])}break;case 15:o(.045,.362,.154,u=>[-2.74+4.57*u,2.3+m(u*v*3.35)*(.87+u*.42),.63*T(u*A*2)]),d(.278,.185,-1.7,2.56,2,-.37,1.59,.18),a(.46,[1.63,1.46,-.74],1.15,[.91,-.22,0]);break;case 16:h(.052,.126,2.47,-1.71,.15,.25,-.16),h(.17,.117,-2.48,-1.74,0,.24,.21),h(.315,.12,3,.18,.28,.31,.05),l(S,.29,.514,.73),a(.511,S,1.28),p(.51);break;case 17:M(.033,.319,4.15,0),M(.09,.31,4.14,v),l([0,4.35,0],.22,.433,.72),o(.437,.153,.44,c([0,4.6,.12],[-1.25,3.6,.91],k),!0),a(.586,k,1.62);break;case 18:l([-1.89,2.19,0],.001,.173,.78),h(.166,.098,2.98,.12,.26,.176,0);for(let u=0;u<7;u++){let x=u*2.39;o(.34+u*.028,.059,.128,c([-2.64*T(x),2.22-1.91*m(x),-.13],[.38,2.23,.34],[2.64*T(x),2.22+1.91*m(x),.17]))}a(.552,S,1.09);break;case 19:o(.043,.181,.227,u=>[-1.49+m(u*v)*.94,.37+3.99*u,0]);for(let u of[-1,1])f(.082,.154,.054,c([-1.52,2.26+u*1.96,0],[-2.1,2.26+u,.04],[-2.73,2.26,0]));l([-2.74,2.27,0],.06,.312,.79);for(let u=-1;u<=1;u++)o(.301+u*.031,.167,.179,c([-2.69,2.26,.14],[.47,2.47+u*1.47,.31],[2.16,2.17+u*.21,.48]),!u);a(.48,[2.16,2.18,.48],1.19,[.5,0,0]);break;case 20:a(.052,k,.9),G(.062,1.96,-1,0,.36,-.27),o(.155,.157,.266,c(k,[.41,1.89,.91],[0,3.66,0])),a(.299,[0,3.66,0],.81);for(let u of[-1,1])o(.379,.168,.3,c([u*2.84,1.11,0],[u*1.17,4.52,.47],[0,3.14,.44]));a(.539,[0,3.14,.44],1.27),p(.536,[0,3.14,.44]);break;case 21:for(let u of[-1,1])for(let x=-1;x<=1;x++)o(.009+.123*(u+1)+.047*(x+1),.141,.186,c([-u*1.87+x*.57,4.02,-.26],[u*.55+x*.57,2.19,.84],[u*1.87+x*.57,.32,.11]));a(.163,S,.67),a(.413,S,1.13);break;case 22:for(let u=0;u<7;u++){let x=u*A/7;o(.054+u*.054,.155,.143,b=>{let F=2.14*m(v*b),z=x+b*v/3.5;return[F*T(z),2.37+F*m(z),-.44*T(b*A)]})}l(S,.361,.543,1.09),a(.554,S,1.14);break;case 23:l([-2.7,2.13,0],.013,.216,.88);for(let u of[-1,1])o(.2,.213,.174,x=>{let b=A*2.4*x,F=u*(1.07-.93*x);return[-2.7+4.79*x,2.16+m(b)*F,T(b)*F]});w(.296,2.14,1.66),a(.435,[2.14,2.14,.52],1.09,[.67,0,0]),p(.53,[2,2.15,.42]);break;case 24:for(let u=0;u<6;u++){let x=(u-2.5)*.8,b=.032+u*.054;o(b,.147,.139,c([x-1.25,4.97,-.46],[x-.23,2.39,.31],[x,.12,.07])),a(b+.146,[x,.12,.07],.57,[.5,0,0])}n(.407,1.15),a(.62,k,1.69);break;case 25:for(let u=0;u<12;u++){let x=u*A/12;f(.007+u*.016,.271,.101,b=>{let F=x+b*1.7,z=(1-b)*2.65;return[z*T(F),2.4+.84*z*m(F),.92*m(F*2)]},0,.206)}l(S,.125,.487,1.3),a(.486,S,1.56),p(.487,S,23),d(.53,.163,.02,A,2.19,.11,3.24,.226);break;case 26:G(.058,1.81,-1,-1.05,.234),G(.168,1.81,1,1.07,.24),l(S,.18,.362,.91),G(.346,2.29,1,.28,.72,1.12),a(.512,[.11,.064,0],1.28),p(.424);break;case 27:{let u=[[-2.82,.81,-.15],[1.83,3.61,.14],[-1.72,2.8,-.52],[2.41,.77,.71]];for(let x=0;x<3;x++){let b=u[x],F=u[x+1];o(.061+x*.133,.096,.192,c(b,[.17,F[1]+.41,.72],F)),a(.151+x*.133,F,.54+x*.151)}h(.469,.092,2.46,.14,.13,.31);break}case 28:for(let u of[-1,1])o(.042+.068*(u+1),.28,.174,x=>[2.36*m(x*A),2.33+u*1.5*m(x*A)+.49*T(x*A),1.24*T(A*x)]);o(.408,.162,.48,c([0,4.67,.31],[.42,2.22,1.12],k),!0),a(.54,S,1.39);break;case 29:G(.017,1.79,-1,-.38,.384,.91),h(.17,.115,1.79,-1.04,.02,.168,0),h(.289,.113,2.21,.84,.16,.193,.11),o(.383,.134,.347,c([-.39,4.47,.24],[.14,2.13,.57],[.31,.37,.11]),!0),a(.47,S,1.04);break;case 30:o(.029,.371,.342,u=>[-2.39+4.86*m(v*u),2.26+m(A*u)*1.66,-1.68*T(A*u)],!0),a(.215,[2.43,2.28,1.57],.88),G(.38,2.09,-1,-.44,.395,-.7),a(.537,[-1.34,2.46,-.43],1.11);break;case 31:for(let u=0;u<8;u++){let x=u%2?1:-1,b=m(u*4.82)*1.84;h(.012+u*.058-.002*u*u,.101,x*(2.94-.12*u),b,.19*u-.6,.129+.012*u,.17)}l(S,.231,.52,1.42),G(.419,2.24,1,0,.68,-1.14),a(.546,S,1.72),a(.619,k,1.01),p(.551,S,27);break}}import*as Ka from"three";import*as ko from"three";function Qn(){let s={ink:"Shadow 080613 a81248 ffdfc1",white:"Light 482940 ffba79 fffff4",sea:"Water 022358 00b2cd c7ffee",ghost:"Air 152340 93c5de f2fcff",iris:"Arcane 21113e ad57de ffd9ff",gold:"Light 4a1f22 f2a331 fff3ab",storm:"Lightning 1a0a5b 616cff 93feff",fire:"Fire 4b0803 ff5714 fff6af",rose:"Nature 4d1038 f053a6 ffdcbc",ice:"Ice 172953 48c6ff dcfbff",steel:"Metal 1a1b29 8b9ecf fffcee",thorn:"Nature 0e302b 70c968 f0ff9a",dusk:"Cosmos 02052e 8a3cfd 9cffff",soil:"Earth 332522 b46647 fcd3a0",venom:"Poison 291135 b4ec29 fcffa2",red:"Blood 350519 f42141 ff9167",ash:"Shadow 080d1b 595175 bfe1ff",mint:"Arcane 07202c 22f8c3 e1fff9"};return`Lacquered Dusk|Ink spreads beneath a broken crescent and splits along a luminous edge.|ink 2.85 L 00brush 16scoop 31arc 53scar-17 68spray
Breath Edge|Air contracts before a flat slash releases two gusts.|ghost 2.12 M 00drain 24slice 36wave 58wisp
Return Angle|The edge ricochets off three corners and pierces the enclosed space.|steel 2.48 M 00zig 20tri 41dart 67shards
Broken Pendulum|A swinging arc snaps at its lowest point and releases an upward spear.|gold 2.9 M 00bell 22fall 44reed 63flare
Single Stroke Seal|A drawn spark bisects a square and pushes its halves apart.|white 1.97 S 00square 24glint 33slice 55fork
Comet Scar|A fiery tail gouges a crater and a slash erupts from the hollow.|fire 3.6 L 00comet 21quake 30plume 48scoop-27 67spray
Mirror Split|Twin cuts meet inside a mirror and shatter it into wedges.|ice 2.72 M 00mirror 25twin 44web 60shards
Whispering Sickle|A wake curls into a tight hook, turns back and cuts its own trail.|iris 2.35 M 00wisp 16hook 42arc-46 60glint
Halved Horizon|A vertical blow splits a horizontal front and fans cracks across the ground.|red 2.95 L 00line 14fall 32fork 48quake 63gust
Edge Skip|A zigzag links two edges and folds diagonally back to a point.|storm 1.88 S 00zig 16twin 35dart-25 56drain
Weight of Silence|Layers of pressure settle on the ground and eject stone splinters.|soil 3.55 L 00crown 16press 36floor 49spires 65plume
Empty Bell|A hollow dome rings outward in three stages and its rim dissolves into dust.|gold 4.12 L 00dome 19bell 33waves 56roar 68mist
Breaking Point|Converging ribbons compress a trembling core into a spray of needles.|mint 2.82 M 00drain 20orb 40glint 49needles 66floor
Storm Threshold|Lightning cracks the ground and lifts charged dust from the fractures.|storm 3.17 L 00floor 14bolt 30quake 42plume 64chain
Vacuum Crown|Crown spires turn inward and a reverse pressure wave vanishes into darkness.|ash 3.35 M 00crown 23drain 39invert 56hole
Giant Exhalation|Expanding ribs press a cloud into a long gust across the clearing.|ghost 3.87 L 00ribs 21mist 38gust 59wave
Still Heart|Light hangs between concentric circles before bursting across the ground.|red 3.04 M 00eye 18waves 37orb 60palm 68floor
Pressure Drop|A pearl drops into an empty circle and a fountain of force strikes back.|sea 2.95 S 00droplet 27floor 34jet 55foam
Inverted Weight|Fragments rise in a ring before a vortex hurls them back down.|dusk 4.3 L 00shards 14lift 32helix 55press 71quake
Temple Piston|A stone ceiling descends between pillars and stops on a luminous shield.|soil 3.71 L 00gate 23press 39dome 57palm 69spray
Oath Chain|Links join opposing points, wrap the core and snap a lock shut.|steel 3.39 M 00chain 20lasso 38orb 50lock 68glint
Whisper Cage|Bars emerge from the ground and braid themselves into a vaulted cage.|iris 4.12 L 00floor 13bars 31dome 49braid 67seal
Hunter Loop|A cord loops around the target and tightens into a thorny snare.|thorn 2.9 M 00hook 17lasso 39thorn 61invert
Mirror Knot|Mirrors fold into a knot and release two reflected blades.|ice 3.28 M 00pages 19knot 44mirror 58twin-35
Seal of Seven Shores|A seven-sided seal arrests the water and holds it inside a solid frame.|sea 3.62 L 00wave 18polygon 32shoal 53foam 67invert
Warden Touch|A palm mark calls up a vertical ward that deflects a luminous arrow.|white 2.45 M 00palm 19veil 32arrow 51fork 68glint
Stillness Edict|Wires crisscross the void and stretch tight between the corners of a cage.|red 3.23 M 00line-35 12web 32box 55lock
Judgment Gates|Two portals fold around a spark and a third bolt seals the passage.|gold 4.05 L 00gate 16mirror 34glint 45bars 66seal
Scorched Decree|Letters smoulder before a fiery cross strikes through the decree.|fire 2.57 M 00script 22flame 41cross 65plume
Web of Time|A web catches the falling rain and sends its streaks back skyward.|dusk 3.74 L 00rain 18web 37hour 58lift
Ink Tide|A pool of ink rises into a wave whose crest bursts into droplets.|ink 3.8 L 00pool 17wave 41brush 58foam
Split Reed Script|A narrow reed splits to write broken marks on both sides.|ash 2.81 M 00reed 21fork 38script 59spray
Shadow Beneath Paper|A blot slips beneath sheets of paper and escapes between their edges.|ink 3.09 M 00pages 19pool 35scar 52wisp
Gale Calligraphy|A brush paints a spiral in midair and scatters strokes into the wind.|ghost 2.79 M 00brush 22spiral 40script 66gust
Spilled Firmament|A sliced circle spills a moving night sky across the clearing.|dusk 4.27 L 00halo 18slice 34hole 45sky 67swarm
Vermilion Signature|Three pen strokes form a mark that a red pin pierces through.|red 2.03 S 00script 19seal 38dart-45 54glint
Washed Seal|Water cuts through a symbol, blurring the edges into a pool below.|sea 3.19 M 00seal 21jet 36rain 54pool
White Negative|A dark lens inverts a luminous image and spits out a sharp streak.|white 2.88 M 00mirror 21hole 38invert 55slice
Endless Scroll|A long scroll unwinds and vanishes into a loop made from its own end.|iris 3.89 L 00pages 17braid 30script 47lasso 63drain
Smoke Letters|Thin smoke rises from a scorched mark and knots above it.|ash 4.21 M 00seal 19plume 32wisp 49knot 63mist
Blooming Blades|Crescents unfurl from a bud and disperse as falling petals.|rose 3.74 L 00orb 15lotus 36fan 58swarm
Thorn Choir|Spiny stems enclose a rosette and trap its dust in a living fist.|thorn 3.83 M 00thorn 21lotus 40swarm 58lock
Wings After Rain|Heavy droplets sprout wings tipped with sharp quills.|mint 4.12 L 00rain 21droplet 37wings 54needles 66wisp
Bursting Bud|A coiled stem scatters gilded seeds before its flower opens.|gold 3.53 M 00helix 18orb 33spray 46lotus 64sun
Ash Rose|A flame fades to reveal a delicate flower carried off on a gust.|fire 3.37 M 00flame 20plume 43lotus 64gust
Luminous Spores|A cloud bursts inside a dome and its spores form constellations.|venom 4.64 L 00dome 19mist 38swarm 58sky
Needle Garden|Cracks sprout spines that fire outward in opposing directions.|thorn 3.05 L 00quake 19thorn 34spires 53fork 66needles
Falling Crown|A crown tilts under tumbling petals and breaks against the ground.|rose 3.83 M 00crown-19 17swarm 35press 55shards 67floor
Moon Moth|Paired wings vanish into an eclipse and return as powder.|dusk 4.32 L 00wings 21halo 33hole 57swarm 68mist
Glass Orchid|An ice flower grows from crystals and casts luminous splinters sideways.|ice 3.55 L 00spires 16flake 36lotus 56shards 67wave
Dawn Step|A dash leaves a sharp trace with a sunburst at its tip.|white 1.7 S 00line 14zig 38sun 55gust
Reverse Wake|The afterimage arrives first and its twin catches up at a mirror.|iris 2.45 M 00dart 18mirror 36zig 53invert
Past the Seventh Threshold|A lunge breaks through an angular sign and scatters rays from its center.|gold 2.09 M 00polygon 18arrow 36dart 53sun
Shortcut|Light slips past an edge and springs out from behind the opposite wall.|ash 1.92 S 00slice 19hole 29veil 48fork-30
Lightning Parry|A vertical discharge rebounds from a curved guard and zigzags upward.|storm 2.29 M 00bolt 22hook 34zig-90 58chain
Beyond Sound|A cut bends the edge of vision before a condensation ring catches it.|ghost 2.37 L 00arc 16dart 40roar 61mist
Surface Sprint|A wake skips over water and breaks the surface into rings and foam.|sea 2.95 M 00pool 12zig 26waves 43floor 64foam
Serpent Trail|Trails of earth wind across the ground and rise as twin fangs.|soil 3.05 M 00floor 14braid 31lift 48twin 65spray
Last Breath Dash|A dash draws power from a circle and leaves a fading ember trail.|fire 2.13 M 00drain 18dart 28line 48flame 67wisp
Hollow Reflection|Trails cross without colliding until a delayed pulse cuts their mark.|steel 2.76 M 00zig-14 17zig+34 34glint 53cross 67seal
Lightning in Ice|A spark freezes inside a snowflake before breaking its arms apart.|ice 3.82 L 00flake 21bolt 42orb 60shards
Broken Cascade|An oblique trail cuts through rain and redirects the falling streams.|sea 3.77 L 00rain 22slice-40 38fork 54wave 66foam
Volcanic Flower|Stone spikes part to release a flower of fire and ash.|fire 4.22 L 00spires 20quake 35jet 47flame 64plume
Northern Fang|A wedge of ice pierces a vortex and splits into a crown.|ice 2.96 M 00spiral 22arrow+62 39fork 55crown 70glint
Caged Wind|Wind trapped in a cube lifts a funnel and tears apart its corners.|ghost 3.61 M 00box 17helix 34lift 53shards 66gust
Split Current|Paired edges divide a wave into two colliding currents.|sea 3.1 M 00wave 19twin 35braid 54palm 66foam
Spear of Sparks|Electrical arcs wrap the spearhead before it plunges into the ground.|storm 2.86 M 00chain 20reed 32fall 45bolt 63floor
Vacuum Under Snow|Snow collapses into a dark aperture and leaves a ring of frost.|ice 4.23 L 00rain 18flake 38hole 53drain 65halo
Basalt Scar|A slow fracture turns and drives tall blades out of the ground.|soil 3.47 L 00scar 23zig 35quake 53spires 69mist
Cinder Scythe|Glowing dust gathers into a scythe and falls in a broad curtain.|fire 3.14 M 00plume 23hook 43arc 53veil 71mist
Eclipse Ward|A dark disk swallows incoming rays and returns their light along its rim.|ash 3.9 L 00sun 15hole 37halo 53roar 63spray
Scales of Weight|Paired circles tip beneath a vertical bar of light.|gold 3.68 M 00mirror 17bell 36reed 59press 70floor
Mist Blade|An eye opens in fog and a narrow blade descends through its center.|ghost 3.34 M 00mist 19veil 34eye 54fall 67glint
Clockmaker|Clock hands align and transform the dial into a turning hourglass.|steel 4.25 L 00halo 18clock 39hour 62invert
Last Witness|A pupil widens, absorbs nearby lights and sheds one bright tear.|mint 3.53 M 00eye 20swarm 32drain 55droplet 71floor
Judgment Quill|A falling feather inscribes a glowing sentence where two lines cross.|white 3.94 M 00quill 23cross 35script 57seal 68glint
Sky Strings|Strings stretched between stars vibrate and release fans of light.|dusk 4.1 L 00sky 17bars 30braid 49fan 65sun
Bleeding Band|A broken band rains ruby splinters and closes tight again.|red 3.25 M 00halo 13scar 30rain 49shards 64lasso
Palm Intercept|A small disk stops a cut and bends its force into a counterstroke.|mint 2.3 S 00slice 21palm 36hook 52scoop
Venom Boundary|A ring of fumes grows thorns and admits the haze into its center.|venom 4.18 L 00pool 14mist 37thorn 49invert 66plume
Hollow Masks|Two ellipses spiral around an eye and vanish into its pupil.|ash 4.23 M 00eye 16mirror 32knot 57hole
Blue Breach|A breach widens under storm pressure and erupts in vertical forks.|storm 3.46 L 00scar 19press 33bolt 47fork+90 62jet
Star Well|Stars spiral down a helix and return as reflections on the well.|dusk 4.81 L 00sky 18helix 39pool 52mirror 69glint
Twin Worlds|Two orbits interlace and form an unstable knot of light.|iris 4.15 L 00orb 16halo+42 32knot 49spiral 65spray
Last Window|A frame fills with darkness torn by rays from behind a curtain.|ink 3.34 M 00square 18veil 29hole 44fan 61sun
Shadow Gorge|Rocks part along a fault and open a passage for shadow.|soil 4.21 L 00quake 17spires 32gate 51scar 64hole
Thousand Thread Pattern|Connections between distant points form a spatial net and snap.|mint 4.07 L 00sky 21web 34box 56fork 67spray
Scorched Second|A clock hand carves away part of its dial and ignites the remaining scar.|fire 3.27 M 00clock 23arc 38scar-52 49flame 69mist
Midnight Fold|Sheets of starlight roll together and unfold on the opposite side.|dusk 4.4 L 00pages 18sky 35helix 54fork 64veil
Anchor Break|A chain stretched through a gate snaps at the threshold.|steel 3.14 M 00gate 18chain 34lock 46scar 58shards
Feather Sanctuary|Wings form a vault over a flower and scatter light upon it.|white 5.42 L 00gate 14wings 28dome 42lotus 54rain 73glint
Burial of the Sun|A solar crown turns toward the ground and its rays disintegrate into dust.|gold 5.24 L 00sun 13crown 29press 42quake 56shards 70mist
Shard Tempest|A glass cube collapses into a vortex that ejects shards into the sky.|ice 4.91 L 00box 14web 27spiral 40shards 53lift 70sky
Abyss Awakening|Fractured ground rises around an open eye as shadow wings dim its light.|ink 5.85 L 00quake 12lift 26eye 40wings 57hole 71invert
Tower of Spirits|Stacked rings climb around a column and the summit bursts from within.|iris 5.45 L 00floor 11jet 21lift 33bars 48crown 62sun 75shards
Storm Concerto|Lightning plays across strings suspended between three blows.|storm 4.67 L 00tri 13bars 25bolt 33slice 39cross 52chain 65roar
Litany of Petals|Every sheet folds into a blossom before the scroll dissolves into petals.|rose 5.71 L 00pages 12script 25lotus 42wreath 54swarm 67gust
Book of Tides|Watery pages lift two waves into a canopy above a vortex.|sea 5.36 L 00pool 12pages 23wave 36dome 50helix 60foam 74waves
Ancient Deadbolt|Chains tighten around a rising pillar and a final seal closes off its light.|steel 5.28 L 00reed 13chain 23lasso 38box 51lock 63seal 72glint
Day Without Sky|Dark bands collide above the ground. A fracture uncovers the sun and scatters stars.|dusk 6.05 L 00mirror 14drain 27hole 38scar 49sun 63sky 71roar`.split(`
`).map((e,a)=>{let[o,l,f]=e.split("|"),[p,c,d,...n]=f.split(" "),[h,...w]=s[p].split(" ");return{id:2801+a,cat:30,kind:"spirit",short:o,name:l,colors:w.map(G=>"#"+G),mods:[],size:1,energy:1,duration:+c,loop:!1,variant:a,element:h,scaleTag:{S:"small",M:"medium",L:"epic"}[d],inspiration:"Spirit Blades",spiritScore:n.join(" ")}})}function Ds(s){let t=(s.spiritScore||Qn()[s.variant%100].spiritScore).split(" ");return t.map((e,a)=>{let[,o,l,f]=e.match(/^(\d+)([a-z]+)([-+]\d+)?$/),p=+o*.01,c=a===t.length-1?1:+t[a+1].slice(0,2)*.01;return{start:p,shape:l,rotation:Number(f)||0,span:Math.min(1-p,Math.max(.33,c-p+.2))}})}import*as qa from"three";function Gs(s){let t=[0,.14,.31,.57],e=[.35,.52,.49,.38];return s.sequence.map((a,o)=>({shape:a,start:t[o],span:e[o]}))}var el={cut:.16,impact:.22,blast:.36,wave:.34,quake:.4,splash:.25};function la(s,t,e,a=0,o=0){return{at:s,type:t,power:Math.min(1.5,e),span:el[t]*(.7+.3*e),x:a,y:o}}var tl={arc:[.36,"cut",.34,-1],hook:[.36,"cut",.38,1],scoop:[.36,"cut",.36,0,1],slice:[.26,"cut",.53,1],cross:[.36,"cut",.67,-.5,-.5],twin:[.36,"cut",.56],dart:[.4,"impact",.42,1],fall:[.48,"quake",.83,0,-1],palm:[.36,"impact",.78],roar:[.28,"wave",.77],bolt:[.41,"impact",.91,0,-1],quake:[.41,"quake",1.14,0,-1],comet:[.47,"blast",1.15,.42,-.8],repel:[.1,"wave",.98],punch:[.38,"impact",1.16,1],nail:[.44,"quake",.96,0,-1],sting:[.47,"impact",.52,1],fault:[.25,"quake",.61],tooth:[.4,"impact",.59,0,-1],divide:[.22,"blast",.58],split:[.55,"impact",.51],strike:[.46,"blast",1.15,0,-1],sparkline:[.24,"cut",.47,1],talon:[.49,"cut",.65,.71,-.7],scorch:[.26,"cut",.53,1],rail:[.27,"cut",.4,1],oar:[.29,"splash",.44,.35,-.65],crest:[.38,"splash",.6,.6,-.4],cascade:[.53,"splash",.55,0,-1],furrow:[.34,"quake",.54]},al={fist:[.6,"impact",1.01],slash:[.341,"cut",.58,.82,.57],claws:[.341,"cut",.63,.88,-.47],sword:[.341,"cut",.62,.82,.57],crossing:[.341,"cut",.72],crash:[.15,"quake",1.09,0,-1],cracks:[.16,"quake",.75,0,-1],blast:[.13,"blast",1.24],reverberate:[.16,"wave",.67],stalagmites:[.19,"quake",.6,0,1],lance:[.49,"impact",.58,1],wave:[.36,"wave",.43,.68],storm:[.19,"impact",.59,0,-1]};function ol(s){let t=s.kind==="gesture",e=t?Gs(s):Ds(s),a=[];for(let{start:o,span:l,shape:f,rotation:p=0}of e){let c=(t?al:tl)[f];if(!c)continue;let[d,n,h,w=0,G=0]=c,M=p*Math.PI/180,v=o+l*d+(t?.022:0);a.push(la(v,n,h,w*Math.cos(M)-G*Math.sin(M),w*Math.sin(M)+G*Math.cos(M)))}return a}function sl(s){switch(Math.floor((s.variant??s.id-1741)/10)){case 1:return[la(.56,"splash",.42,1)];case 2:return[la(.44,"wave",.49),la(.815,"splash",1.12,0,-1)];case 4:return[la(.34,"impact",.59,0,1),la(.815,"impact",.55,0,-1)];case 6:return[la(.094,"quake",.81,-.77),la(.284,"quake",1.04),la(.442,"quake",.77,.77)];case 8:return[0,1,2,3].map(e=>la(.11+e*.34/3,"quake",.61+.13*e,0,1));case 11:return[la(.35,"cut",.46,.86,.27)];case 12:return[la(.29,"wave",.71)];case 16:return[la(.22,"impact",.61,0,1)];default:return[]}}function Ns(s){if(s.loop)return[];let t;switch(s.kind){case"blade":t=Ls(s).map(({at:a,power:o,ground:l,x:f,y:p})=>la(a,l?"quake":o>1.18?"blast":o<.81?"cut":"impact",o*.84,f,p));break;case"elemental":t=sl(s);break;case"spirit":case"curse":case"breath":case"gesture":t=ol(s);break;default:return[]}let e=[];for(let a of t.sort((o,l)=>o.at-l.at)){let o=e.at(-1);o&&(a.at-o.at)*s.duration<.195?a.power>o.power&&(e[e.length-1]=a):e.push(a)}return e}function Us(s){if(!s||s.main===!1||s.shieldMode==="still"||s.loop)return[];let{kind:t,id:e,seed:a=e}=s,o=(...p)=>p.includes(e),l=(p,c,d,n,h=0,w=0)=>({at:p,type:c,power:d,span:n,x:h,y:w}),f=s.style==="stylized"||s.style==="toon"||s.style==="cartoon";if(t==="celestia"||t==="grimoire"||t==="umbra"){if(!Array.isArray(s.score))return[];if(o(3103,3105,3142,3147,3164,3166,3168,3169,3200,3403,3404,3408,3411,3414,3418,3419,3420,3421,3425,3427,3429,3430,3432,3433,3440,3444,3448,3449,3450,3454,3459,3466,3474,3475,3477,3480,3483,3486,3490,4104,4107,4110,4119,4120,4122,4127,4158,4159,4161,4168,4176,4178,4186,4190))return[];let p=[0,.088,.29,.505],c=[.61,.74,.62,.495],d={comet:[.47,"impact",.89,.36,.48,-.88],smite:[.485,"impact",.86,.34,0,-1],storm:[.47,"impact",.65,.26,.04,-1],fault:[.24,"quake",.53,.39,.2,-.91],cross:[.155,"cut",.4,.16,.78,.62],duel:[.17,"cut",.46,.17,-.76,.62],claw:[.17,"cut",.47,.19,.81,-.55],bite:[.485,"impact",.58,.22,0,-1],weight:[.49,"quake",.74,.35,0,-1],fissure:[.225,"quake",.57,.31,.2,-.89],spark:[.23,"blast",.4,.2,.11,.73],dart:[.32,"impact",.32,.16,.71,-.43],ray:[.24,"blast",.48,.21,.97,-.24],sickle:[.22,"cut",.35,.17,-.87,.42],rip:[.225,"cut",.36,.18,.26,.96],arrow:[.48,"impact",.32,.22,.35,-.84]},n=s.scaleTag==="wielki"?1.16:.91,h=[];s.score.forEach((G,M)=>{if(!d[G]||M>=4)return;let[v,T,m,A,S,k]=d[G];h.push(l(p[M]+c[M]*v,T,n*m,A,S,k))});let w=[];for(let G of h.sort((M,v)=>v.power-M.power))if(w.every(M=>Math.abs(M.at-G.at)*(s.duration||3)>.32)&&w.push(G),w.length===3)break;return w.sort((G,M)=>G.at-M.at)}if(t==="bolt"){if(o(329,533))return[];let p=o(502,503,517),c=o(526,700,958),d=s.duration||1,n=f?7:3.85*(s.style==="natural"?.81:1),h=f?0:a*.013,w=[];for(let M=Math.ceil(h);M<h+d*n;M++){let v=(M-h)/(d*n);if(v<.038||v>.85)continue;let T=Math.sin(68.138*(M+8)+a*.671)*31337.375,m=f?.61+.39*(T-Math.floor(T)):.82+.18*Math.cos(5.7*v*d*(s.style==="natural"?.81:1));w.push(l(v,"impact",m*(c?.96:p?.43:.69),c?.31:.21,p?1:.05,p?.04:-1))}let G=[];for(let M of w.sort((v,T)=>T.power-v.power))if(G.every(v=>Math.abs(v.at-M.at)*d>.4)&&G.push(M),G.length===(e===958?3:d>1?2:1))break;return G.sort((M,v)=>M.at-v.at)}if(t==="laser"&&o(608,729))return[l(.31,e===608?"splash":"impact",.48,.26,.96,.16)];if(t==="orb"&&o(515,543))return[l(.48,"blast",.62,.31,.17,.89)];if(t==="portal"&&e===685)return[l(.32,"cut",.43,.22,.41,.88)];if(t==="beam"&&e===409)return[l(.25,"blast",.64,.33,0,1)];if(t==="slash"){if(e===899)return[];let p=o(252,258,263,278,951,964),c=l(.096,"cut",p?.66:.39,p?.24:.17,e===253?0:.89,e===253?-1:.43);return o(256,267)?[c,l(.26,"cut",.43,.17,.82,-.56)]:e===964?[c,l(.424,"cut",.48,.18,-.9,.26),l(.752,"cut",.59,.23,.62,-.69)]:[c]}return t==="meteor"?e===443?[l(.326,"impact",.81,.38,.06,-1)]:o(652,953)?[.174,.41,.792].map((p,c)=>l(p,"impact",e===953?.63:.43,.24,[.32,0,-.32][c],-1)):[l(.41,"impact",o(411,463,549,717,959)?1.09:.78,.41,.21,-.98)]:t==="projectile"?o(378,392,484,686)?[l(2/3-.47,"impact",.41,.2,.53,-.85),l(1+1/3-.47,"impact",.27,.15,-.38,-.88)]:o(361,380,401,403,511,530,554,582,601,774)?[l(.42,e===601?"splash":o(361,380,401,774)?"blast":"impact",o(380,554)?.72:.46,.28,.92,-.39)]:[]:t==="nova"&&!o(386,667,677,705)?[l(.8,"blast",o(663,952,980,1e3)?1.21:.63,.37,.11,.89)]:t==="implosion"&&o(333,349,437,580,675,978)?[l(.787,"impact",.75,.31,.03,-.83)]:t==="quake"?[l(.803,"quake",o(38,41,259,556,587)?1.03:.78,.52,.09,-.98)]:t==="crack"&&!o(196,246,756)?[l(.803,"quake",o(100,658,960)?.71:.38,.31,.38,-.72)]:[]}function Ws(){let{sin:s,cos:t,PI:e}=Math,a=2*e,o=[0,2.24,0],l=[0,.07,0],f=[0,4.6,0],p=[-2.85,2.1,0],c=[2.85,2.1,0],d=[-2.34,.08,0],n=[2.34,.08,0],h=A=>{A(-1),A(1)},w=(A,S)=>{for(let k=0;k<A;k++)S(a*k/A,k)},G=(A,S,k,u=0)=>[A[0]+S,A[1]+k,A[2]+u],M=(A,S,k,u=0)=>G(A,t(S)*k,u,s(S)*k),v=(A,S,k,u=0)=>G(A,t(S)*k,s(S)*k,u),T=(A,S,k)=>A.map((u,x)=>u+(S[x]-u)*k);return{C:o,G:l,H:f,L:p,R:c,A:d,B:n,both:h,many:w,plus:G,ring:M,face:v,mix:T,bend:(A,S,k)=>u=>G(T(A,S,u),...k.map(x=>4*u*(1-u)*x)),sin:s,cos:t,PI:e,tau:a}}function Es(s,t){let{C:e,G:a,H:o,L:l,R:f,A:p,B:c,both:d,many:n,plus:h,ring:w,face:G,mix:M,bend:v,path:T,arc:m,line:A,circle:S,spiral:k,zap:u,puff:x,solid:b,rock:F,dust:z,hit:O,fissure:ie,burst:ae,wall:N,roar:W,lasso:U,eddy:E,slide:oe,panel:X,sin:R,cos:Z,PI:D,tau:_,random:B}=t;switch(s){case 0:N(6,e,1.63,3,D/2),d(i=>m(19,G(e,i>0?0:D,3.8),e,0,1.2,.3,.28,18,4)),O(37,e),W(43,e,a,1.2),ae(59);break;case 1:N(4,e,1.34,5),A(14,[-4,3.9,.4],e,.07,17),O(31,e,.81),m(32,e,c,0,1.1,1,.087,18),O(51,c);break;case 2:F(6,p,[2,1.1,0],.72),m(15,p,a,0,.76,0,.24),O(32,a),m(33,a,f,.1,.76,0,.35),O(51,f,1,[3,1,0]);break;case 3:n(5,(i,r)=>N(6+r*2,G(e,i,1.29),.88,5,i)),n(8,i=>A(25,G(e,i,4),G(e,i,1.4),.06,22)),O(47,e,1.49),S(47,e,2.31,D/2,13,.19);break;case 4:N(4,e,1.51,8),d(i=>{let r=[i*3,2,0];U(8,r,e,.58),m(34,e,r,0,-1.3,1,.22,19,1),O(52,r,.82)});break;case 5:d(i=>m(7,a,[i*1.72,3.49,.4],-i*.68,.5,.7,.25,28)),W(30,[0,1.9,-2],[0,2.1,1.8],1.28),ae(51,a,1.47);break;case 6:N(4,e,1.88,5,-D*.5),A(16,e,a,.34,13),ae(30),m(34,a,[0,.2,-2.5],-.4,4.24,2.2,.21,27),O(61,[0,.2,-2.5]);break;case 7:m(5,l,e,0,-.8,1,.2,18),A(10,f,e,.08,16),N(22,e,.69,4),S(24,e,1.04,1.52,20,.14,1),W(46,e,f);break;case 8:d(i=>N(3,h(e,1.13*i,0),1.18,7)),n(6,i=>k(11,G(e,i,2.46),e,.7,0,1,30,.09,0,i)),W(43,e,[0,2.7,3],1.61);break;case 9:d(i=>n(5,(r,C)=>F(3+C*3,[i*1.16,.06,C*.67-1.6],[i*.55,2+C*.25,0],.36))),oe(22,[0,.08,-2],[0,.08,2]),d(i=>W(36,e,[i*3,1,1])),ae(54);break;case 10:m(4,l,a,.36,-.62,.6,.18),m(22,a,c,.63,3.46,-.57,.45,35),O(56,c,1.31,[1,1,0]);break;case 11:oe(3,p,a),U(13,a,e,.44,15),m(28,e,p,1.48,2.2,-.37,.35,29),ae(57,p,1.21);break;case 12:d(i=>U(5,[i*2.7,2.1,0],e,i*.62,23)),S(27,e,.73,1.43,18,.18,1),O(44,e),m(44,e,o,1.16,.3,1,.28,12);break;case 13:k(5,a,e,2.41,.2,1.6,32,.31),A(36,e,o,.24,9),m(46,o,a,-.65,.45,.82,.39,15),ae(61,a,1.55);break;case 14:m(3,p,a,.63,1.23,.3,.13,14,1),A(19,f,[0,1,0],.28,17),O(36,[0,1,0]),W(40,[0,1,0],a);break;case 15:d(i=>m(4,h(e,i*2,-1.64),e,i*.79,.42,1,.19,22,1)),W(26,e,o),n(5,i=>A(46,o,G(o,i,.91),.082));break;case 16:U(4,p,f,.74,23),A(30,f,p,.11,29,1),oe(30,c,p,29),O(59,p,1.26,[-3,.28,0]);break;case 17:S(3,[-1.42,1.52,0],1.42,D/2,29,.26),A(28,p,c,.19,17,1),F(45,c,[-1.4,2.8,0]),ie(51,c,p,1.32);break;case 18:m(4,p,[-.4,2.24,0],0,1.28,.6,.27,13),z(18,e,[0,-.1,0],1.65),m(36,f,a,-1.45,.65,1,.32,17),O(53,a,1.34);break;case 19:d(i=>{let r=[2.5*i,.1,0];O(9,r,.74),m(10,r,e,-1.79*i,2.5,1.16*i,.22,39)}),O(49,e,1.7),S(49,e,2.15,D/2,12);break;case 20:O(4,p,.79),m(7,p,[1.5,3.84,.7],-.26,1.25,1,.17,24),m(31,[1.5,3.84,.7],c,.72,-.16,.31,.29,14),O(46,c,1.26);break;case 21:d(i=>N(3,h(e,1.25*i,0),1.13,4)),n(6,i=>m(11,G(e,i,1.87),e,.26*Z(i),.33*R(i),.32,.08,18)),W(31,e,[0,2.24,-3.3],1.5);break;case 22:A(4,a,[-1,2.66,0],.22),O(17,[-1,2.66,0],.83),m(19,[-1,2.66,0],[1.5,2.35,.8],.1,.4,.7,.26,16),W(35,[1.5,2.35,.8],a);break;case 23:d(i=>T(5,48,.23,r=>G(h(a,0,1.14+2.32*r),i*r*_*1.43,1.15+r*.36,i*R(D*r)))),z(12,a,[0,.78,0],1.7,44),O(53,o,1.08);break;case 24:d(i=>A(7,[3*i,2,0],e,.31,18,4)),z(24,e,[0,0,0],1.4),N(24,e,.58,5),W(42,e,f,1.49);break;case 25:oe(5,p,a,18),m(21,a,f,-.56,.54,.39,.39,23),n(6,(i,r)=>F(22+r*4,[.32*r,.06,0],[.5,.51+.31*r,0],.28)),O(46,f);break;case 26:m(2,l,e,.2,.9,.13,.12,17),A(11,c,e,.11,9),O(20,e,.72),m(23,e,f,-.12,-1.22,1.38,.29,22),O(45,f);break;case 27:d(i=>{O(5,h(a,.46*i,0),.61),T(7,42,.22,r=>G(e,D*(2.44*r+(i+1)/2),1.74+.28*i,.87*i*R(r*_)))}),ae(50);break;case 28:N(5,e,1.27,5),A(7,[0,1.9,-2],e,.38,16),O(23,e),k(25,e,c,.58,1.86,.94,26,.27),O(53,c);break;case 29:F(5,a,[0,3.51,0],.88,54),A(12,a,o,.31,24),W(26,l,h(o,0,-.73),1.2),n(6,i=>m(44,[0,3.7,0],w(a,i,2.5),0,.55,.3,.08,24));break;case 30:m(5,l,f,0,-2.01,.71,.13,27,1),O(18,a,.63),m(32,f,p,.5,-.88,1,.16,25,1),O(57,p);break;case 31:k(5,f,e,1.14,.28,3,35,.12,1),m(40,e,[-2,.1,-1.7],.78,2.7,.3,.25,24,1),ae(63,[-2,.1,-1.7]);break;case 32:A(5,o,a,.18,17,1),O(22),F(26,a,[-1.2,1.53,.61],.59),U(29,a,l,.54,24),z(42,l);break;case 33:A(7,l,f,.11,25,1),O(31,e),d(i=>m(34,e,[i*2.6,.06,0],i*.71,.94,1,.16,17,1)),d(i=>O(51,[i*2.6,.06,0]));break;case 34:k(2,a,h(a,0,.24),2.72,.38,1.7,30,.096,1),U(32,a,o,.61,22),O(54,o,1.22);break;case 35:X(3,p),X(8,c),A(6,o,l,.14,15),O(21,l,.74),U(22,l,f,.83,26),A(48,f,c,.14,11,1),O(59,c);break;case 36:d(i=>{m(5,e,[i*2.62,3.1,0],.1,1,.7,.14,20,1),m(25,[i*2.62,3.1,0],[-i*1.82,.38,.4],i*1.12,-.36,1,.14,28,1)}),O(43,[0,.91,.26],1.4);break;case 37:A(4,p,o,.089,15,1),m(18,l,c,-.11,-.81,.39,.25,22),oe(40,c,p),O(60,p);break;case 38:n(4,(i,r)=>{let C=w(a,i,1.78);F(2+r*3,C,[0,3.68,0],.19),A(12+r*4,C,w(a,i+D/2,1.78,3),.11,18,1)}),O(39,h(a,1.78,3)),k(39,o,a,1.91,2.52,1,29,.11,1);break;case 39:A(1,p,l,.12,14,1),U(13,l,f,.7,21),A(34,f,c,.12,10,1),u(20,l,f),u(31,f,c),u(43,o,a,1.8),ae(52);break;case 40:for(let i=0;i<9;i++){let r=[R(i*3.1)*.52,.07,i*.66-2.7];O(4+i*5,r,.37+.04*i,[0,.2,1.5])}F(41,[0,.12,1.91],[0,1.2,1.58],.84),z(49,a,[0,2,2],2.12,49);break;case 41:oe(4,p,a),A(7,[-4,.68,.1],e,.17,24),O(31,e),d(i=>m(33,e,h(f,.4,i*1.4),0,i*.44,1,.123,22));break;case 42:d(i=>{let r=[i*1.07,.08,-.9],C=h(r,0,0,2.21);oe(5,h(r,0,0,-2),r),F(11,r,[0,.58,.2],.54),m(25,r,C,.1,1.31,0,.127,24),O(49,C,1.04)});break;case 43:m(4,p,[.82,3,0],-.44,2.1,.52,.24,32),O(36,[.82,3,0],1.38),n(8,(i,r)=>{let C=w(a,i,2.54);m(37+r,[.82,3,0],C,0,.4,.4,.089,16),O(53+r,C,.5)});break;case 44:d(i=>{let r=h(e,0,i*1.62);m(5,l,r,-.7,.28,1,.11,18,1),A(23,r,e,.17,9)}),X(5,[1,.1,0]),X(5,c),A(31,l,f,.24,22),O(45,[1,2.1,0]),O(52,f);break;case 45:n(7,(i,r)=>{let C=[(r-3)*.65,.07,-.18];F(4,C,[0,.55+B(),0]),A(15+r*3,h(C,0,.2,-3),C,.115,16),O(32+r*3,C,.72,[0,.7,2])}),ae(53);break;case 46:N(5,e,1.74,4,D/4),m(4,p,l,-.87,.47,.23,.17,15,1),m(18,l,c,0,3.93,-1,.29,34),ae(52,c,1.44),m(55,c,a,0,1.2,.1,.12,14);break;case 47:S(5,[-1.5,1,0],1,1.56,19,.14),d(i=>{let r=[2.55,.09,1.34*i];m(22,p,r,0,.06,.26*i,.15,18,2),A(40,r,p,.19,25),n(5,(C,g)=>z(42+4*g,M(r,p,g*.2),[0,1.12,0],.88,7))});break;case 48:d(i=>{let r=h(e,1.56*i,-.62);S(4,r,1.5,1.51,28,.2,1),oe(5,h(a,1.55*i,0,-2),h(a,1.55*i,0,2),32),m(34,r,e,-i,.52,.84,.19,23)}),O(57,e,1.55);break;case 49:N(4,e,2.1,4,D*.25);for(let i=0;i<3;i++)A(6+i*18,[0,1,-3],e,.36,13),O(19+i*18,e,.72+i*.4);d(i=>u(55,e,[i*1.74,3.52,0])),ae(64);break;case 50:for(let i=-5;i<=5;i++){let r=[i*.52,.05,0];z(5+3*Math.abs(i),r,[.32,2.1,0],1.22,15),m(18,r,[i*.52+Math.sign(i),3.7,0],.25,.25,1,.084,29)}W(46,e,[0,1.1,2.52]);break;case 51:T(5,53,.13,i=>[7*i-3.5,.15+.66*R(D*i),1.27*R(2*_*i)],2,31,86),n(19,(i,r)=>z(6+2.7*r,[7*r/19-3.5,.1,1.27*R(i*2)],[0,.93,0],.87,5)),ae(57,c,.86);break;case 52:for(let i=-6;i<=6;i++){let r=i/12*D,C=[3*R(r),.08,0];F(3+2*(6-Math.abs(i)),C,[-R(r)*.52,.55+Z(r)*3.49,0],.47,56),O(46+2*Math.abs(i),h(C,0,.62+Z(r)*3.49),.57)}break;case 53:oe(2,c,p),z(9,a,[-3,.66,0],2.08,28),n(8,(i,r)=>F(29+3*r,[-2.2+.63*r,.07,0],[1,.55+.42*r,0],.34)),A(33,p,[3,3.8,0],.27,29);break;case 54:k(4,[0,.6,0],a,3,.12,2.41,40,.16),n(9,(i,r)=>{let C=w(a,i,2.11);ie(24+r,C,w(a,i,3.35)),A(35+r,C,a,.087,19),z(42+r,C,[-1.3*Z(i),.29,-1.3*R(i)])});break;case 55:d(i=>{let r=h(a,2.04*i,0);z(2,r,[0,1.7,0],1.63),k(6,r,e,1.04,.45,i*1.52,33,.2)}),E(33,e,2.8,1.24);break;case 56:d(i=>{let r=h(a,0,0,.77*i);X(4,r,1.22),oe(17,r,h(r,3*i,0),24),ie(19,r,h(r,-2.61*i,0)),O(38,r,.98,[3*i,.55,0])}),ae(48);break;case 57:E(3,a,4.2,1.66),n(7,(i,r)=>{let C=[(r-3)*.65,.11,0];A(32+3*r,h(C,.31,4.9),C,.047,16,2),O(49+3*r,C,.61)});break;case 58:z(3,p,[3,1.2,0],1.82,40);for(let i=-4;i<=4;i++)F(18+Math.abs(i),a,[i*.82,3.61-.5*Math.abs(i),0],.31,46),m(39,[i*.82,3.61-.5*Math.abs(i),0],e,0,.72,.24,.086,19);O(58,e,1.34);break;case 59:ie(5,[0,.1,-3],[0,.1,3],1.4),d(i=>n(6,(r,C)=>{let g=[i*2,.09,C*.78-2];F(11+C*5,g,[-i*.81,1.51+C*.53,.18],.49),m(18+C*5,g,[0,2.26+.54*C,g[2]],i*.61,.27,.12,.17,26)}));break;case 60:d(i=>z(4,[i*2,.18,0],[-i*2,.73,0],1.22)),A(14,o,a,.31,22),O(36,a,1.39,[2.7,.3,0]),n(9,(i,r)=>m(36,a,[3.17,.35+r*.39,0],0,.47,.21,.068,25));break;case 61:N(4,e,.94,6),d(i=>m(19,e,[i*2.7,.1,.4],.13,1.4,.1,.3,27)),d(i=>O(46,[i*2.7,.1,.4],1.16));break;case 62:T(3,27,.24,i=>w(a,-1.13+i*5.38,1.97)),d(i=>{let r=w(a,i*1.13,1.97);k(29,r,h(r,.32,4),.84,.12,1.45,25,.16),O(53,h(r,.32,4))});break;case 63:S(3,a,1.83,0,18,.06),m(6,o,a,-1.33,-.32,.37,.31,27),O(33),n(12,i=>z(38,w(a,i,1.23),[0,2.38,0],1.23,7));break;case 64:m(5,p,c,.16,4.41,0,.32,29),O(34,o,1.22),d(i=>m(37,o,[i*2.42,.09,0],0,-1.23,.3,.2,19)),d(i=>O(56,[i*2.42,.09,0]));break;case 65:ie(4,p,c),W(14,a,e),A(30,l,f,.13,11),n(7,i=>m(32,e,h(f,.4,1+R(i),Z(i)),0,1,.14,.098,23)),z(42,e,[3,1,.1],1.4);break;case 66:d(i=>T(5,38,.22,r=>G(h(e,0,i*.99),i*r*_*1.5,.96))),A(23,l,e,.16,20,1),W(41,e,f,1.35);break;case 67:A(4,l,a,.18,15),O(19);for(let i=0;i<5;i++){let r=[(i-2)*.91,.1,0];ie(20+i*6,a,r),k(23+i*6,r,h(r,.2,1.43+i*.76),.44,.15,1.16,22,.17),O(28+i*6,r,.64)}break;case 68:n(4,i=>{let r=w(a,i,2.52);z(3,r,[-Z(i),1,-R(i)],1.26),m(8,r,e,.94*Z(i),0,.87*R(i),.19,29)}),O(37,e,1.45,[0,3.71,0]),A(36,e,o,.21,14);break;case 69:n(8,(i,r)=>{let C=w(a,i,1.93);F(3+r,C,[-.54*Z(i),2.37,-.54*R(i)],.23),m(19+r,w(a,i,1.39,2.37),o,.44*Z(i),.2,.44*R(i),.17,23)}),O(49,o,1.52),d(i=>A(51,o,h(o,3.9*i,0),.19,16));break;case 70:n(8,(i,r)=>{let C=[(r-3.5)*.81,.06,0];F(4,C,[0,2.52,0],.65),u(20+r*2,h(C,0,2.52),h(C,.81,2.66))}),A(34,o,a,.25,14),ae(49,a,1.23);break;case 71:N(4,e,1.74,7),m(12,l,f,0,1.61,1.2,.067,21,3),u(32,f,h(e,0,-.34,-2)),O(44,h(e,0,0,-2),1.24);break;case 72:m(5,a,l,-.47,.74,0,.29),T(22,25,.2,i=>h(e,-2.85+5.7*i,1.72*R(i*_),1.31*Z(i*_))),d(i=>O(47,h(f,0,i*.87),1.04));break;case 73:d(i=>A(3,[0,2.1,-1.34],[i*2.44,2.1,0],.09,26,1)),O(29,e,1.11),n(9,i=>A(32,e,G(e,i,2.18),.102,18,3));break;case 74:for(let i=-2;i<=2;i++){let r=[i*1.23,.11,0];F(4,r,[0,2.92,0],.22),i<2&&u(18+(i+2)*7,h(r,0,3),h(r,1.23,3))}d(i=>{u(49,[i*2.46,3,0],[i*2.46,.08,0]),O(57,[i*2.46,.08,0])});break;case 75:b(4,[0,5.1,0],[0,-3.3,0],.64,1,39),A(24,l,e,.26,16),O(40,e,1.44,[2,0,0]),n(8,i=>u(40,e,G(e,i,1.94),.48));break;case 76:d(i=>n(6,(r,C)=>{let g=[i*(1.41+.36*C),.51+.65*C,0];m(6+C*2,g,e,i*.33,.94,i,.091,26)})),W(42,e,[0,2.34,4],1.52);break;case 77:F(3,a,[0,2.33,1.26],.83),n(6,(i,r)=>A(7,[-1.53+.61*r,1.21,-3],e,.133,19)),d(i=>k(28,e,[2.64*i,.17,1.7],.44,1.54,i*1.27,31,.27));break;case 78:u(9,o,e,1.64),O(19,e),d(i=>{let r=[i*1.4,.34,.38];u(23,e,r),n(5,C=>u(34,r,w(r,C,1.67),.77)),O(48,r)});break;case 79:S(4,a,2.3,.01,18,.15),n(11,(i,r)=>{let C=w(a,i,2.1);F(8+1.6*r,C,[-Z(i),3.28+.61*R(3*i),-R(i)],.4),A(39,e,w(a,i,1.1,3.27),.106,13)}),O(49,e,1.72);break;case 80:F(7,a,[.77,3.87,0],.61),n(6,i=>k(17,w(a,i,2.26),o,1.14,.11,1.63,38,.068,1,i)),z(22,a,[0,2.29,0],1.46);break;case 81:S(5,a,1.45),z(12,a,[0,1.81,0],1.79,46),n(5,i=>S(13,[0,1.34,0],1.26,i,23,.063)),A(28,o,e,.11,14),O(43,e,1.7);break;case 82:A(4,l,c,.11,21,1),O(25,c,.91),U(26,c,l,.34,31),m(35,c,l,.15,1.65,.33,.2,20),O(56,l);break;case 83:for(let i=0;i<5;i++){let r=[(i-2)*1.13,.14,(i%2-.5)*.71];z(4+i*9,r,[0,1,0],1.36),x(4+i*9,r,[0,0,0],1,3,16)}A(44,c,e,.14,9),O(54,e);break;case 84:m(4,l,c,0,2.6,.4,.12,32),O(36,c,1.08),n(8,i=>z(39,w(c,i,.83,1.4),[0,-1.54,0],1.13,7));break;case 85:n(7,(i,r)=>{let C=w(a,i,1.42);F(3,C,[.44,.72,0],.16),k(5+r*3,C,a,1.29,.21,-1.63,39,.117,1,i)}),ae(51,a,.82);break;case 86:d(i=>{A(7,[-3,2.1+i*1.82,0],[3,2.1-i*1.82,0],.19,17),z(23,e,[1.72,0,0],.84),O(44+5*i,[3,2.1-i*1.82,0],1.13)});break;case 87:k(3,a,o,.4,1.27,2.36,41,.16),z(11,e,[0,1.74,0],1.51,30),n(11,(i,r)=>m(36+r,o,w(a,i,2.69),1.12*Z(i),.42,1.12*R(i),.094,21));break;case 88:m(7,p,c,.1,.58,.64,.22,27,1),A(31,a,o,.17,13),O(42,e,1.63,[1,3,0]),n(8,i=>A(39,e,w(o,i,1.51),.052,19));break;case 89:d(i=>{n(7,(r,C)=>m(6+C,h(a,.37*i,0),[i*(1.84+.23*C),4.47-.22*C,.2],i*.8,.58,.14,.14,28)),m(39,[i*3,3.7,.12],a,-.1,-.66,.3,.31,22)}),ae(60,a,1.23);break;case 90:A(3,a,o,.17,23,1);for(let i=0;i<3;i++)T(23+i*5,25,.21,r=>[3.28*r,4.63-.43*i+.23*R(8*r),.47*Z(6*r)],0,43);S(41,a,1.86,.02,15,.17);break;case 91:n(5,(i,r)=>S(5+r*5,e,2.06,i,28,.067,1)),A(47,o,a,.43,11),ae(57,a,1.38);break;case 92:for(let i=-3;i<=3;i++)for(let r=-2;r<=2;r++)S(3+2*(i+3),[i*.67,2.24+.72*r,.11*(r%2)],.42,1.38,19,.05,1);d(i=>W(31,e,[3.41*i,2.24,.21],1.03));break;case 93:N(4,e,1.94,8),n(8,(i,r)=>A(7+r,G(e,i,3.55,-1),G(e,i,.92),.083,16)),x(24,e,[0,0,0],1.32,4,26),W(48,e,[0,1.86,3.55],1.8);break;case 94:X(4,c),n(3,(i,r)=>m(7+r*3,[-3,1.45+r*1.19,0],a,.2,.29,.8,.171,24)),W(36,a,f,1.22),u(55,f,c);break;case 95:k(4,a,o,2.8,.33,2.21,36,.26),d(i=>k(37,o,a,.34,2.24,2.04*i,25,.16,0,i*D*.52)),ae(60);break;case 96:S(4,e,1.19,1.49,21,.11),n(11,i=>A(8,G(o,i,1.83),e,.046,27)),W(35,e,p),ie(51,p,c,1.33);break;case 97:F(5,a,[0,4.51,0],.39),d(i=>{u(19,[4*i,3.13,0],o,1.15),u(32,[3*i,1.13,0],e,.96)}),u(44,o,a,1.55),ae(56);break;case 98:d(i=>k(4,[0,2.27+i*2.16,0],e,2.31,.08,2*i,36,.19)),A(36,[2.77,4.32,.68],[-2.77,.16,.68],.27,15),O(44,e,1.71);break;case 99:d(i=>{X(2,[1.68*i,.12,0],4.23),n(3,(r,C)=>{let g=[1.62*i,1.13+C,0];m(4+C*9,[-3.4*i,1.36,0],g,0,2.12,-.41,.11,25),O(29+C*9,g,.69)})}),A(6,[-1.7,4.21,0],[1.7,4.21,0],.17,18,1),ae(55,a,1.55),E(52,a,4.25,2.2);break}}function Os(s,t){let{C:e,G:a,H:o,L:l,R:f,A:p,B:c,both:d,many:n,plus:h,ring:w,face:G,mix:M,path:v,arc:T,line:m,circle:A,spiral:S,zap:k,puff:u,solid:x,rock:b,dust:F,hit:z,fissure:O,burst:ie,wall:ae,roar:N,eddy:W,slide:U,sin:E,cos:oe,PI:X,tau:R,random:Z}=t,D=[-2.86,4.35,-.3],_=[2.86,4.35,-.3],B=(g,Y,j,P=.48,V=37)=>b(g,Y,j.map(($,q)=>$-Y[q]),P,V);function i(g,Y,j,P=.17){for(let V=1;V<Y.length;V++)m(g+(V-1)*j,Y[V-1],Y[V],P,j),u(g+V*j,Y[V],[0,0,0],P*3,2,17)}let r=(g,Y,j,P,V)=>n(P,($,q)=>{let L=w(Y,$,j);B(g+1.5*q,L,w(Y,$+.18,j*1.18,V*(q%2?.72:1)),.24)}),C={A:g=>{ae(g,e,2.1,3,X/2),i(g,[o,p,c,o],6,.21)},B:g=>{U(g,p,a,10),z(g+10,a,.88,[0,3,0])},C:g=>{r(g,e,1.08,14,1.85),A(g,e,1.21,.1,18,.21)},D:g=>n(4,(Y,j)=>{let P=w(a,Y,2.65);m(g,P,o,.16,18),B(g+j,P,o,.59)}),E:g=>N(g,[0,2.1,-3],[0,2.28,3.8],1.53),F:g=>d(Y=>n(7,(j,P)=>B(g+P,e,[Y*(3.52-.21*P),4.75-.61*P,-.5+.25*P],.42))),G:g=>{ie(g,a,1.12),B(g,a,o,.86),r(g,a,.74,8,2.3)},H:g=>{for(let Y=-3;Y<=3;Y++)m(g+Y+3,h(a,.69*Y,0),h(o,.69*Y,0),.079,17,4),m(g+5,h(l,0,.62*Y),h(f,0,.62*Y),.097,17)},I:g=>{B(g,a,[0,5.51,0],.52,49),m(g,a,[0,5.9,0],.17,14),z(g+13,o,.73)},J:g=>{for(let Y=-2;Y<=2;Y++)m(g+2*Math.abs(Y),h(l,-1,.32*Y),h(f,.68,.32*Y),Y?.081:.46,14);z(g+14,f,.9,[2,0,0])},K:g=>n(8,(Y,j)=>{B(g+j,G(e,Y,.56),G(e,Y+.65,2.08),.34),v(g+j,20,.14,P=>G(e,Y+P*1.5,.85+P*1.31))}),L:g=>{i(g,[D,l,e,a,c],5,.22),n(6,(Y,j)=>B(g+j*2,h(D,.58*j,0),h(p,.57*j,1.6-.23*j),.36))},M:g=>{ie(g,a,1.27),d(Y=>O(g+3,a,[Y*3.4,.09,Y*1.5],1.35))},N:g=>{U(g,p,c),n(10,(Y,j)=>{let P=M(p,c,j/9);B(g+2*j,P,h(P,.42,.71+Z()*1.27),.4)})},O:g=>{n(9,Y=>m(g,G(e,Y,2.72),e,.24,16,4)),z(g+17,e,.95)},P:g=>d(Y=>n(4,(j,P)=>b(g+3*P,[Y*(2.45-P*.49),.07,-.44],[Y*.54,3.87-.78*P,P*.2],.54))),Q:g=>{N(g,f,l,.75),n(6,(Y,j)=>b(g+j*2,[2.8-j,1.87,.1],[-1.28,1.81,.16],.35))},R:g=>d(Y=>n(3,(j,P)=>{let V=[(1.3+.64*P)*Y,.1,0];b(g+P,V,[-Y*.81,1.63,.37],.37),T(g+9+P,V,o,.7*Y,.72,1,.1)})),S:g=>n(9,(Y,j)=>{let P=w(a,Y,1.95);m(g+j,h(P,.8,5.9),P,.17,14),z(g+14+j,P,.39)}),T:g=>d(Y=>{B(g,h(e,3*Y,0),e,1.05),m(g,h(e,3.45*Y,0),e,.23)}),U:g=>n(26,(Y,j)=>x(g+Z()*7,a,[oe(Y)*4,4+Z()*4,E(Y)*4],.1+.2*Z(),0,39)),V:g=>d(Y=>{i(g,[a,e,[3.5*Y,4,0]],8,.3),B(g+6,e,[3*Y,3.3,.15],.53)}),W:g=>n(11,(Y,j)=>{let P=G(a,.28+.26*j,3.85);B(g+j,a,P,.27),m(g+j,a,P,.077,17)}),X:g=>{m(g,D,c,.39,15),m(g+4,_,p,.39,15),z(g+10,e,.7)},Y:g=>{m(g,a,e,.49,9),n(5,(Y,j)=>m(g+9,e,h(o,1.42*(j-2),0),.16,12))},Z:g=>{k(g,D,a,1.38),k(g+4,a,_,1.24),k(g+7,_,l,1.06)},a:g=>d(Y=>S(g,a,o,1.81,.21,1.43,28,.2,0,Y*X/2)),b:g=>{B(g,a,e,.93),B(g,o,e,.93),i(g,[a,f,o,l,a],5,.14)},c:g=>W(g,a,3.28,1.73,-1),d:g=>n(32,(Y,j)=>{let P=w(o,Y,2.47*Z());B(g+j*.51,P,h(P,-.47,-1.62*Z()-.64),.22,23),u(g+j*.48,P,[-1.2,-2.62,.01],.067)}),e:g=>n(8,Y=>k(g+Z()*9,e,G(e,Y,2.63),1.11)),f:g=>{m(g,[-4,1.03,0],[4,1.03,0],.26,16),d(Y=>m(g+3,[4*Y,1.21,0],[0,1.24,0],.07,10))},g:g=>{z(g,e,1.6),n(10,Y=>B(g,G(e,Y,.46),G(e,Y,2.11),.33,26))},h:g=>d(Y=>{let j=h(e,0,0,1.2*Y);n(4,(P,V)=>{let $=G(j,P+X/4,1.77);m(g+2*V,$,G(j,P+3*X/4,1.77),.154,9),Y<0&&m(g+4,$,h($,0,0,2.4),.14,12)})}),i:g=>n(6,(Y,j)=>{let P=w(a,Y,1.83);b(g+j,P,[0,3.21,0],.44),m(g+j,P,h(P,0,3.91),.067,11)}),j:g=>i(g,[p,o,c,l,_],6,.19),k:g=>d(Y=>v(g,26,.21,j=>G(e,j*R,1.48+j*.44,2.82*Y*(.5-j)))),l:g=>{A(g,e,1.94,X/2,19,.17),n(13,Y=>m(g+5,G(e,Y,1.94),G(e,Y+.62,.84),.13,11,4))},m:g=>{i(g,[c,e,D,l,f],6,.31),B(g+9,e,D,.41)},n:g=>d(Y=>v(g,26,.15,j=>h(M(l,f,j),0,Y*E(j*R)*1.46,Y*oe(j*R)))),o:g=>{n(9,Y=>m(g,w(a,Y,2.24),o,.109,17)),S(g,a,o,2.24,.11,-1,22,.12)},p:g=>{N(g,l,f,1.15),B(g,l,f,.69,27)},q:g=>{S(g,o,a,.5,2.1,-1.65,23,.18),F(g+21,a,[0,1.32,0],1.91,31)},r:g=>i(g,[p,D,_,c,p],5,.095),s:g=>{n(8,Y=>m(g,w(o,Y,2.88),e,.14,16)),u(g+15,e,[0,0,0],1.62,2,25)},t:g=>n(7,(Y,j)=>{let P=h(p,.67*j,.53*j);m(g+j*2,P,h(P,.69,0),.19,7),B(g+j*2,P,h(P,.31,.81),.34)}),u:g=>n(22,(Y,j)=>{let P=G(e,Y,.38+1.23*Z());B(g+Z()*5,P,h(P,.91*oe(Y),E(Y),.73),.31,26),u(g+j*.14,P,[3*oe(Y),4*E(Y),2],.07)}),v:g=>{N(g,o,a,1.07),B(g,o,a,.87,25)},w:g=>n(7,(Y,j)=>T(g+j,l,c,Z()*.79,1.14+Z()*1.23,E(Y),.17,19,4)),x:g=>{U(g,p,c),n(8,(Y,j)=>O(g+2*j,M(p,c,j/7),h(M(p,c,j/7),.76,0,2.12*(j%2?1:-1)),.9))},y:g=>{z(g,o,1.02),n(8,Y=>B(g,o,w(o,Y,1.71,-.51),.21,27))},z:g=>{z(g,a,1.26),S(g,a,a,.28,3.47,1.51,19,.19)}};for(let g of s.split(" "))C[g[0]](Number(g.slice(1)))}function Xs(s,t){let{C:e,G:a,H:o,L:l,R:f,A:p,B:c,both:d,many:n,plus:h,ring:w,face:G,mix:M,path:v,arc:T,line:m,circle:A,spiral:S,zap:k,puff:u,solid:x,rock:b,dust:F,hit:z,fissure:O,burst:ie,roar:ae,eddy:N,slide:W,sin:U,cos:E,PI:oe,tau:X,random:R}=t;function Z(i,r,C,g){v(i,r,C,g,4,32,63),d(Y=>v(i+1,r,C*.19,j=>h(g(j),C*Y*.52,C*Y*(.42+.45*U(j*6)),.03),0,29,53))}function D(i,r,C,g=0){n(3,(Y,j)=>Z(i+j*4,19,.17,P=>{let V=X*P+Y,$=C*(.79+.1*j+.061*U(7*V+Y)+.024*E(26*V));return h(r,$*E(V),$*U(V)*E(g),$*U(V)*U(g))}))}let _=(i,r,C,g=.41,Y=52)=>b(i,r,C.map((j,P)=>j-r[P]),g,Y),B={A:i=>{D(i,e,1.87),n(12,r=>T(i+4,w(a,r,.94),w(o,r,.53),.53*E(r),0,.41*U(r),.106,21,4))},B:i=>n(14,(r,C)=>{let g=w(a,r,1.72+.43*R());b(i+.48*C,g,[.41*E(r),.86+1.79*R(),.43*U(r)],.24+.27*R()),F(i+C*.51,g,[0,.4,0],.49,4)}),C:i=>d(r=>n(5,(C,g)=>T(i+g,[3.79*r,1.07+g*.58,0],[.19*r,1.67+g*.3,0],-.21*r,.31,.52,.13,19))),D:i=>{n(6,r=>v(i,25,.15,C=>G(e,r+C*5.36,(1-C)*2.59,U(r)*C))),u(i+14,e,[0,0,0],1.28,4,31)},E:i=>{d(r=>Z(i,18,.21,C=>h(M(l,f,C),0,r*1.36*U(oe*C),.6*U(oe*C)))),D(i+5,h(e,0,0,.63),1.01)},F:i=>n(9,(r,C)=>Z(i+C,20,.14,g=>h(o,.67*(C-4)+.22*E(6*g+r),-4.47*g,U(r+g)))),G:i=>{n(10,r=>T(i,G(e,r,2.52),e,.4*E(r),-.25,.71,.18,14,4)),z(i+15,e,.81)},H:i=>{Z(i,19,.53,r=>h(M(l,f,r),0,.28*U(r*11),0)),z(i+19,f,.73,[3,0,0])},I:i=>n(3,(r,C)=>{u(i+5*C,e,[0,0,0],1.47+C*.78,4,29),A(i+4*C,e,.62+.71*C,oe/2,13,.117)}),J:i=>{ae(i,a,o,1.02),n(6,r=>_(i+2,w(a,r,1.26),w(o,r,.87,-.71),.24,29))},K:i=>n(4,r=>Z(i,27,.119,C=>w(M(a,o,C),r+C*7.58,.63+1.79*C))),L:i=>Z(i,28,.26,r=>h(e,2.8*U(X*r),1.4*U(2*X*r),.98*E(X*r))),M:i=>n(15,(r,C)=>b(i+Math.floor(C/5)*3,h(a,.98*(C%5-2),0),[0,.62+Math.floor(C/5)*1.21,.13*U(r)],.48,47)),N:i=>d(r=>v(i,22,.169,C=>h(M(l,f,C),0,r*(.42+.32*E(C*21))*U(45*C),r*.32),3,24,90)),O:i=>{n(13,(r,C)=>_(i+C*.63,w(a,r,.82),w(e,r,2.12,.7*U(r)),.3)),A(i+5,e,2.13,.37,23,.115)},P:i=>{D(i,l,.9),ae(i+4,l,[1.34,2.24,0],1.27)},Q:i=>{O(i,p,c,1.79),d(r=>O(i+7,a,[1.61*r,.09,-2.62*r],1.2))},R:i=>{n(13,r=>T(i,e,G(e,r,3.54),.43*U(r),-.26*E(r),1.24,.177,19)),z(i,e,1.19)},S:i=>{n(7,r=>T(i,w(a,r,1.96),o,.9*E(r),.26,.9*U(r),.149,24)),z(i+23,o,.78)},T:i=>n(6,(r,C)=>A(i+C*2,h(e,0,0,-2.96+1.09*C),1.24+.11*C,oe/2,15,.158)),U:i=>{n(7,r=>k(i+R()*5,G(e,r,2.57),e,1.8)),z(i+12,e,.83)},V:i=>d(r=>Z(i,23,.41,C=>h(M(a,o,C),r*2.35*U(oe*C),0,.53*E(X*C)))),W:i=>Z(i,24,.33,r=>G(o,oe+.21+(oe-.42)*r,3.67,.43*U(oe*r))),X:i=>d(r=>Z(i+2*r,17,.29,C=>h(M(a,o,C),r*5.41*(.5-C),0,.63*U(oe*C)))),Y:i=>n(7,(r,C)=>T(i+C,w(o,r,.94,.87),w(a,r,1.76),-.7*E(r),0,.6*U(r),.19,16,4)),Z:i=>{T(i,f,e,0,-.74,.47,.21,11),D(i+7,e,.86),T(i+11,e,f,0,.89,.54,.27,13)},a:i=>n(9,r=>v(i,23,.12,C=>w(a,r,2.47*E(oe*C/2),3.7*U(oe*C/2)))),b:i=>d(r=>n(5,(C,g)=>b(i+1.6*g,[2.28*r,.09,0],[r*.21*U(C),.48+g*.86,.32*E(C)],.44,49))),c:i=>{F(i,e,[0,.19,0],1.66,35),n(9,(r,C)=>F(i+.68*C,w(a,r,1.8),[0,1.81,0],.59,6))},d:i=>{d(r=>S(i,e,a,2.97,.18,1.74,24,.29,4,r*oe/2)),F(i+19,a,[0,.31,0],1.34,24)},e:i=>{k(i,l,o,1.37),k(i+7,o,f,1.27),k(i+14,f,a,1.47)},f:i=>n(5,(r,C)=>Z(i+2*C,17,.19,g=>h(M(l,f,g),-.48*E(r),.66*(C-2)+.55*U(6*g+r),.56*U(r)))),g:i=>ie(i,a,1.35),h:i=>n(18,(r,C)=>_(i+C*.55,a,G(e,r,1.78+.38*R(),R()-.5),.13+.28*R())),i:i=>{W(i,p,c),n(6,(r,C)=>z(i+3*C,M(p,c,C/5),.69))},j:i=>d(r=>Z(i,26,.29,C=>w(M(p,f,C),C*9.46+r*oe/2,1.19,C*1.56))),k:i=>d(r=>v(i,23,.234,C=>w(M(a,o,C),C*9.36*r,1.63*Math.abs(2*C-1)+.28))),l:i=>n(10,r=>Z(i,19,.19,C=>G(e,r+C*1.23,.31+C*1.98,.52*U(C*oe)))),m:i=>{n(5,(r,C)=>{let g=h(p,.27*C,0,C*.43-.86);_(i+C,g,h(l,0,E(r),U(r)),.31,26),T(i+C+6,h(l,0,E(r),U(r)),c,0,1.64,.72*U(r),.12,18)}),z(i+25,c,1.12)},n:i=>Z(i,27,.16,r=>h(M(l,f,r),0,1.18*E(r*7*oe),U(r*7*oe))),o:i=>{D(i,h(o,0,-.51),1.42,1.26),u(i+6,o,[0,0,0],1.64,2,31)},p:i=>{z(i,e,1.57),D(i,e,2.11)},q:i=>{_(i,a,e,1.02,44),n(3,r=>A(i,e,1.42,r,17,.123))},r:i=>n(6,(r,C)=>T(i+2*C,w(e,r,2.8),a,.26,-1.62,.74,.19,20,4)),s:i=>{u(i,e,[0,0,0],1.82,2,18),u(i+8,e,[0,0,0],1.19,4,22),Z(i,21,.14,r=>h(M(l,f,r),0,1.85*U(r*22)*Math.exp(-65*(r-.5)**2),0))},t:i=>d(r=>Z(i,26,.175,C=>h(M(a,o,C),1.52*U(oe*3*C+r*.5),0,r*E(C*8)))),u:i=>{k(i,o,a,2.36),d(r=>Z(i+6,18,.16,C=>h(M(a,o,C),r*.57*U(C*oe)+.17*E(26*C),0)))},v:i=>n(16,(r,C)=>x(i+.75*C,w(o,r,2.11),[-1.42,R()-2,.21],.21+.19*R(),0,44)),w:i=>{ae(i,o,a,1.26),D(i+14,a,2.43,oe/2)},x:i=>d(r=>{T(i,[r*3.1,.07,0],e,-.81*r,.29,.12,.17),k(i+7,e,[r*2.96,4.52,0],1.47)}),y:i=>n(14,r=>T(i+R()*6,e,w(o,r,2.55),-.38,1.11,.42,.086,23)),z:i=>{n(9,r=>k(i+R()*5,w(a,r,1.87),e,1.12)),u(i+9,e,[0,0,0],1.76,2,21)}};for(let i of s.split(" "))B[i[0]](Number(i.slice(1)))}import*as Bt from"three";import*as _o from"three";import*as St from"three";var il=`
  float hash3(vec3 p){
    p=fract(p*.1031);p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float rock(vec3 p){
    vec3 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    vec3 d=vec3(1.,0.,0.);
    return mix(mix(mix(hash3(a),hash3(a+d.xyy),f.x),mix(hash3(a+d.yxy),hash3(a+d.xxy),f.x),f.y),
               mix(mix(hash3(a+d.yyx),hash3(a+d.xyx),f.x),mix(hash3(a+d.yxx),hash3(a+1.),f.x),f.y),f.z);
  }
`;function Da(s,t){let[e,a,o]=t.colors.map(v=>new St.Color(v)),l=t.lod<2&&t.quality!=="eco",f={time:{value:0},fade:{value:1},low:{value:e},mid:{value:a},hot:{value:o},grain:{value:t.turbulence??1},salt:{value:t.seed%127*.123}},p=new Map;function c(v){if(p.has(v))return p.get(v);let T=v==="glow",m=v==="shadow",A=T||m,S=new St.ShaderMaterial({uniforms:f,transparent:!0,side:St.DoubleSide,forceSinglePass:!0,depthWrite:!A,blending:T?St.AdditiveBlending:St.NormalBlending,vertexShader:`
      varying vec3 pos,norm,eye;
      void main(){
        vec3 n=normal;
        vec4 p=vec4(position,1.);
        #ifdef USE_INSTANCING
          mat3 m=mat3(instanceMatrix);
          n=m*(n/max(vec3(.0000001),vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
          p=instanceMatrix*p;
        #endif
        vec4 v=modelViewMatrix*p;
        pos=position;norm=normalMatrix*n;eye=-v.xyz;
        gl_Position=projectionMatrix*v;
      }`,fragmentShader:`
      varying vec3 pos,norm,eye;
      uniform float time,fade,grain,salt;
      uniform vec3 low,mid,hot;
      ${il}
      void main(){
        vec3 p=pos*3.1+salt;
        float a=fade;
        vec3 col;
        ${A?`
          float d=length(pos.xy)*2.;
          float v=smoothstep(0.,1.,1.-d);
          ${m?"col=vec3(.002,.003,.006);a*=v*.86;":"col=mix(mid,hot,v*v*v);a*=v*v*.68;"}
        `:`
          vec3 n=normalize(norm)*(gl_FrontFacing?1.:-1.),v=normalize(eye);
          float broad=rock(p*2.);
          float grit=${l?"rock(p*18.)":"broad"};
          n=normalize(n+vec3(broad-.5,grit-.5,broad-grit)*grain*.136);
          vec3 l=normalize(vec3(-.51,.79,.43));
          float diffuse=max(0.,dot(n,l));
          float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
          float spec=pow(max(0.,dot(n,normalize(l+v))),34.);
          float stripe=reflect(-v,n).y;
          float env=exp(-abs(stripe-.29)*9.)+.52*exp(-abs(stripe+.54)*19.);
          float ao=.74+.25*broad+.13*grit;
          ${v==="bronze"||v==="dark"?`
            vec3 alloy=mix(vec3(.64,.28,.062),mid,.24);
            col=(alloy*(.048+.74*diffuse+env*.86)+hot*(spec*1.52+.22*rim))*ao;
            ${v==="dark"?"col*=vec3(.21,.32,.49);":""}
          `:v==="light"?`
            col=mix(mid,hot,.31+.57*diffuse+.1*grit)*(.91+rim*.65+spec);
          `:v==="jewel"?`
            col=low*.46+mid*(.14+diffuse*.39+env*.58)+hot*(rim*.67+spec*1.7);
          `:`
            float f=rock(p*1.31+grain*(broad-.5)+time*.14)+.13*(grit-.5);
            float seam=1.-smoothstep(.004,.068,abs(f-.51));
            float heat=${v==="plasma"?"smoothstep(.21,.81,f)*.8+seam*.55":"seam*seam*.87"};
            col=mix(vec3(.015,.011,.019),low,.35)*(.44+diffuse*1.5)*ao;
            col+=mid*(heat+.27*rim+.1*diffuse)+hot*(spec*.42+heat*heat*.49+.21*rim);
          `}
        `}
        if(a<.003)discard;
        gl_FragColor=vec4(col,a);
        #include <colorspace_fragment>
      }`});return p.set(v,S),S}function d(v,T,m){return T.renderOrder=m==="shadow"?0:m==="glow"?8:2,v.add(T),T}function n(v,T,m,A=0){let S=d(v,new St.Mesh(T,c(m)),m);return S.position.y=A,S}function h(v,T,m,A=s){let S=d(A,new St.InstancedMesh(v,c(T),m),T);S.frustumCulled=!1;let k=new St.Object3D;return S.instanceMatrix.setUsage(St.DynamicDrawUsage),{begin(){S.count=0,S.instanceMatrix.needsUpdate=!0},add(u,x,b,F,z=F,O=F,ie=0,ae=0,N=0){F<=1e-5||z<=1e-5||O<=1e-5||S.count>=m||(k.position.set(u,x,b),k.scale.set(F,z,O),k.rotation.set(ie,ae,N),k.updateMatrix(),S.setMatrixAt(S.count++,k.matrix))}}}let w=h(new St.PlaneGeometry,"shadow",18),G=h(new St.PlaneGeometry,"glow",24);function M(v,T){f.time.value=v,f.fade.value=t.loop?1:St.MathUtils.smoothstep(T,0,.064)*(1-St.MathUtils.smoothstep(T,.84,1)),w.begin(),G.begin()}return{mesh:n,batch:h,fine:l,start:M,shade:w,glow:G}}function pa(s,t,e=.16){let a=new St.IcosahedronGeometry(1,s),o=a.attributes.position;for(let l=0;l<o.count;l++){let f=o.getX(l),p=o.getY(l),c=o.getZ(l),d=1+e*(Math.sin(f*5.2+t+c*2)*Math.cos(p*7.7-t)+.54*Math.cos(c*9+f*3+t)+.24*Math.sin(f*23+p*19));o.setXYZ(l,f*d,p*d,c*d)}return a.computeVertexNormals(),a}var{sin:Xt,cos:Aa,PI:Lo,max:Hs,min:Rs}=Math,Ja=_o.MathUtils.smoothstep;function Do(s,t,e){let{start:a,batch:o,fine:l,glow:f,shade:p}=Da(s,t),c=e===1||e===9,d=e===6||e===11,n=e===7||e===5||e===9,h=c?"jewel":n?"basalt":"plasma",w=o(pa(l?5:2,t.seed,c?.23:.103),h,45),G=o(pa(1,t.id,.24),n?"dark":"basalt",180),M=o(new _o.OctahedronGeometry(1),"light",520),v=l?64:26,T=[.43,1.3,-1.23,2.77,.02,-2.16,-.54,.18,2.16,.83,-1.64,.67][e],m=l?220:70;function A(x,b){a(x,b),w.begin(),G.begin(),M.begin()}function S(x,b,F){A(b,x);let z=Rs(1,x/F),O=1-z**(n?2.75:1.88),ie=x-F,ae=Ja(ie,0,.142),N=Ja(z,0,.39),W=Ja(ie,-.022,.052)*(1-ae),U=(d?.47:1.08)*Xt(T*O)*O;for(let oe of[-1,1]){let X=(1.03+oe*.136)*(.48+.52*N),R=X*(1-ae),Z=R*(1-.63*W),D=oe*(Z+(3.67-X)*O),_=2.6+oe*U,B=oe*O*(1.21*Aa(T)+.77*Xt(T*z*2)),i=R*(1+.36*W);w.add(D,_,B,Z,i,i,b*oe*.62,0,0),f.add(D,_,B-.43,R*3.1),p.add(D,.055,B,R*3.5,R*2.7,1,-Lo/2);for(let r=0;r<v;r++){let C=r*2.39996+oe*b*(d?1.67:.72),g=1-2*(r+.5)/v,Y=Math.sqrt(1-g*g),j=1+.22*Xt(r*13.47+b*2)+.066*Aa(b*5+r),P=Hs(0,ie+.016*Aa(8*r)),V=P*(5+14*(.5+.5*Xt(r*4.43))),$=(.081+.084*(1+Xt(r*3.82)))*(1-Ja(P,.13,.36)),q=D+oe*g*Z*j+Xt(r*3.31)*V*.62,L=Hs(.07,_+Aa(C)*Y*i*j+Aa(r*3.87)*V-17*P*P),le=B+Xt(C)*Y*i*j+Xt(r*3.87)*V;(n||r%3)&&G.add(q,L,le,$*.81,$*(c?1.92:.77),$*.55,b+r,C,r),(n||c||r%5===0)&&M.add(q,L,le,.021,$*(c?1.93:1.24),.029,b+r,C,r)}for(let r=0;r<m;r++){let C=r/m,g=2.4*r+b*oe*1.1,j=(1.12+(.4+.37*Xt(17*r))*C+.18*Aa(b*2+r))*R,P=(.009+.007*Xt(18*r))*N*(1-ae),V=O*C*C*3.1;M.add(D+oe*(.36+Xt(r*3.1)*.64)*Z+oe*V,_+j*Aa(g)+oe*V*U*.2,B+j*Xt(g),P*(1+C*3.3),P,P,0,0,.37*Xt(g))}}let E=Ja(ie,-.088,.016)*(1-Ja(ie,.018,.148));f.add(0,2.6,.68,.59*E,4.87*E,.2);for(let oe=0;oe<32;oe++){let X=oe*2.4,R=E*(.53+.66*Xt(27*oe)+Ja(ie,0,.12)*2.1);M.add(.14*Aa(3*oe),2.6+R*Xt(X),R*Aa(X),.018*E,.21*E,.018,X-Lo/2)}}function k(x,b,F,z,O){let ie=Rs(b,1),ae=1-ie,N=T+x*2.4,U=e===2||e===8||e===10?4.6*Xt(N):O*(1.1+2.6*F[2]),E=Xt(ie*Lo)*(d?1.84:n?.24:.81);return[z[0]+ae*U+Aa(N+ie*T)*E,z[1]+(1-ie**(n?2.15:1.48))*(5.7+F[3]*1.87),z[2]+ae*(F[1]-.5)*5+Xt(N+ie*T)*E]}function u(x,b,F,z){w.add(...x,b,b*(c?1.69:.92),b*.92,F+z,.41*z,c?.44:F*.7+z),f.add(...x,b*3.06),p.add(x[0],.04,x[2],b*4,b*3,1,-Lo/2)}return{begin:A,moons:S,fall:k,stone:u}}function ls(s,t){let e=Math.floor((s.variant??s.id-1501)/12);if(!t){let p=1664525,c=1013904223;for(let n=0;n<16;n++)c=Math.imul(p+1,c),p=Math.imul(p,p);let d=Math.imul(p,(s.seed??s.id)^2904274034)+c>>>0;t=()=>(d=Math.imul(d,1664525)+1013904223>>>0)/4294967296,t()}let a=s.style==="toon"?.041:s.style==="stylized"?.029:s.style==="natural"?-.016:0,o=[.56,.54,.67,.64,.65,.58,.61,.7,.62,.65,.66,.68,.7,.67,.65,.55,.63,.66,.56,.67][e],l=[2.6,.15,.1,.2,2.8,3.2,.3,4.25,.1,2.9,.15,.15,.4,.15,3.5,.2,2.45,.14,2.91,1.3][e],f=Array.from({length:48},()=>[t(),t(),t(),t()]);return{peak:o,height:l,shards:f,bend:a}}function Ys(s,t){let e=t.variant??t.id-1501,a=Math.floor(e/12),o=e%12,{sin:l,cos:f,sqrt:p,pow:c,exp:d,abs:n,max:h,min:w,floor:G,PI:M}=Math,v=2*M,T=se=>h(0,w(1,se)),m=se=>T(se)**2*(3-2*T(se)),A=se=>1-(1-T(se))**3,S=(se,ye,K)=>d(-((se-ye)**2)/(K*K)),k=t.style==="cinematic",u=t.style==="toon",x=t.quality==="eco"?0:k?2:1,b=h(0,w(3,t.lod|0)),F=x>0&&b<2,O=((t.seed??t.id)>>>0^2904274034)>>>0,ie=()=>(O=Math.imul(O,1664525)+1013904223>>>0)/4294967296,ae=ga(ie),N=[0,1,0],W=[0,0,1],U=[0,.036,0],E=[0,0,0],oe=(se,ye,K,pe=1)=>[ye*f(se),K,ye*l(se)*pe],X=(se,ye,K,pe)=>[se[0]+ye,se[1]+K,se[2]+pe],R=(se,ye,K)=>[se[0]+(ye[0]-se[0])*K,se[1]+(ye[1]-se[1])*K,se[2]+(ye[2]-se[2])*K],Z=se=>({value:se}),D={clockX:Z(0),phaseX:Z(0),windX:Z(new Bt.Vector2),startX:Z(ie()*9.7),vitalX:Z(1),darkX:Z(new Bt.Color(t.colors[0])),midX:Z(new Bt.Color(t.colors[1])),lightX:Z(new Bt.Color(t.colors[2])),noiseX:Z(ae),fluxX:Z(t.turbulence??1),modeX:Z(u?0:k?3:t.style==="natural"?2:1),affinityX:Z(o)},_=`
    #define CALDERA_DETAIL ${F?1:0}
    uniform vec3 darkX,midX,lightX;
    uniform vec2 windX;
    uniform float clockX,phaseX,startX,vitalX,fluxX,modeX,affinityX;
    const float tau=6.28318530718;
    varying vec2 uvX;
    varying vec4 styleX;
    varying vec3 localX;
    float sat(float x){return clamp(x,0.,1.);}
    mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
  `,B=`
    uniform sampler2D noiseX;
    float n2(vec2 p){
      vec2 f=fract(p);
      return texture2D(noiseX,(floor(p)+f*f*(3.-2.*f)+.5)/256.).r;
    }
    float fb(vec2 p){
      mat2 m=mat2(1.71,1.27,-1.27,1.71);
      float v=n2(p);p=m*p+.84;
      #if CALDERA_DETAIL
        v=.56*v+.27*n2(p);p=m*p+.74;
        return v+.17*n2(p);
      #else
        return .67*v+.33*n2(p);
      #endif
    }
    float halo(float d,float v){return exp(-abs(d)*v);}
    float ink(float d,float w){
      float a=clamp(.65*fwidth(d),.00065,.036);
      return 1.-smoothstep(w-a,w+a,abs(d));
    }
  `,i=[];function r(se,ye,K,pe,te,{blend:J=!0,parts:re=1,extra:he="",noise:de=!0}={}){let me=new Bt.InstancedBufferGeometry().copy(new Bt.PlaneGeometry(2,2,re,1)),ve=["aStart","aFinish","aParam","aHint"].map(Ae=>{let je=new Bt.InstancedBufferAttribute(new Float32Array(K*4),4);return je.setUsage(Bt.DynamicDrawUsage),me.setAttribute(Ae,je),je});me.instanceCount=0;let xe=new Bt.ShaderMaterial({uniforms:D,transparent:!0,side:Bt.DoubleSide,depthWrite:!1,forceSinglePass:!0,blending:J?Bt.AdditiveBlending:Bt.NormalBlending,vertexShader:_+`
        attribute vec4 aStart,aFinish,aParam,aHint;
        ${he}
        void main(){
          styleX=aParam;
          uvX=position.xy;localX=vec3(0.);
          float t=clockX;
          vec4 mv=modelViewMatrix*vec4(aStart.xyz,1.);
          float unit=length(modelViewMatrix[0].xyz);
          ${pe}
          gl_Position=projectionMatrix*mv;
        }`,fragmentShader:_+(de?B:"")+`
        void main(){
          vec2 q=uvX;
          float t=clockX,s=styleX.x;
          vec3 col=midX;
          float alpha=1.;
          ${te}
          alpha*=styleX.z*vitalX;
          if(alpha<.0014)discard;
          if(modeX<.5){
            alpha=floor(alpha*5.+.68)*.2;
            col=floor(min(col,vec3(1.25))*5.+.32)/5.;
          }else if(modeX<1.5)col=min(col*1.12,vec3(1.46));
          gl_FragColor=vec4(clamp(col,vec3(0.),vec3(8.)),sat(alpha));
          #include <colorspace_fragment>
        }`}),be=new Bt.Mesh(me,xe);be.name="VFX \xB7 "+se,be.frustumCulled=!1,be.renderOrder=ye,s.add(be);let Se={n:0,finish(){if(be.visible=this.n>0,me.instanceCount=this.n,!!this.n)for(let Ae of ve)Ae.clearUpdateRanges(),Ae.addUpdateRange(0,this.n*4),Ae.needsUpdate=!0},write(Ae,je,Be,Ie,Ce,$e,Le=0,De=0,Qe=E,gt=0){if(Be<.001||$e<.002||this.n>=K)return;let $t=this.n++;ve[0].setXYZW($t,Ae[0],Ae[1],Ae[2],Be),ve[1].setXYZW($t,je[0],je[1],je[2],De),ve[2].setXYZW($t,Ie,Ce,$e,Le),ve[3].setXYZW($t,Qe[0],Qe[1],Qe[2],gt)}};return i.push(Se),Se}let C=r("Seals",3,92,`
    vec3 n=normalize(aFinish.xyz);
    vec3 x=normalize(cross(abs(n.y)>.96?vec3(0.,0.,1.):vec3(0.,1.,0.),n));
    vec3 y=cross(n,x);
    vec2 p=rot(aParam.w)*position.xy*aStart.w;
    mv=modelViewMatrix*vec4(aStart.xyz+x*p.x+y*p.y,1.);
  `,`
    float r=length(q);
    if(r>1.) discard;
    float a=atan(q.y,q.x+.00001);
    float d=r-.825;
    if(modeX<.5){
      float point=.52+.48*cos(floor(a*8./tau+.5)*3.14159);
      float y=abs(fract(a*8./tau+.5)-.5);
      float graphic=step(abs(r-.74),.033)+step(.68,r)*step(r,.93-y*.61)*point;
      graphic+=step(abs(r-.55),.014)+step(abs(d),.008);
      if(s>1.5)graphic=step(.3,r)*step(r,.92-.64*y);
      col=mix(midX,lightX,step(.753,r));
      alpha=.84*graphic*step(r,.95);
    }else if(modeX<1.5){
      vec2 paint=rot(5.*r-t*.63)*q;
      float grain=fb(paint*6.8+vec2(startX,-t*.47));
      float brush=.78+.22*sin(a*3.+t*.84);
      float stroke=ink(d+(grain-.48)*.17*brush,.062*brush);
      float trace=ink(d+.131+(grain-.52)*.11,.018*brush);
      float edge=ink(d+.215-.068*sin(a*4.-1.4*t),.013);
      col=mix(midX,lightX,smoothstep(.71,.91,r))*(.77+.36*grain);
      alpha=stroke+.76*trace+edge*.79;
      if(s>1.5)alpha=pow(max(0.,1.-r),2.);
    }else{
    float k=styleX.y;
    if(s<.5){
      float count=10.+2.*mod(affinityX,4.);
      float phi=fract(a*count/tau+.5)-.5;
      float theta=(abs(phi)-.5)*tau/count;
      float teeth=step(.24,fract(a*count*3./tau));
      float radial=r*cos(theta);
      float seg=ink(d,.004)+ink(r-.781,.003)+ink(r-.708,.0025);
      seg+=ink(radial-.76,.003)+ink(radial-.49,.003);
      seg+=teeth*ink(r-.799,.006);
      float ring=ink(length(vec2(phi*.31,r-.643))-.048,.0035);
      float ray=ink(phi*.25,.003)*(step(.54,r)-step(.725,r));
      float mark=ink(abs(phi)*.33+abs(r-.635)-.091,.004);
      float center=ink(r-.28,.004)+ink(r*cos((abs(fract(a*3./tau+.5)-.5))*tau/3.)-.226,.003)*step(r,.5);
      float light=.92*seg+.74*mark+.56*ring+.71*ray+.67*center;
      float veil=halo(d,11.)+halo(r-.635,12.)*.64;
      col=midX*(.62+veil)+lightX*light*1.56;
      alpha=.11*veil+.74*light;
    }else if(s<1.5){
      float u=fb(rot(r*1.13-t*.43)*q*6.+t*.41);
      float f=fb(q*21.+u*1.83);
      d+=fluxX*(u-.5)*.084;
      float stripe=halo(d,77.)+.39*halo(d+(f-.5)*.073,48.);
      float foam=sat(.49+1.4*(f-.47))*halo(d,10.);
      #if CALDERA_DETAIL
        float shear=n2(q*58.+f*1.77+vec2(.73*t,u));
        float curl=d+.064+.086*(f-.5)+.011*(shear-.5);
        float echo=ink(curl,.0035)+.25*halo(curl,38.);
        stripe+=echo*(.23+.46*shear);
        foam*=.6+.77*shear;
      #endif
      col=midX*(.89+foam)+lightX*stripe*1.8;
      alpha=(.19*foam+stripe*.95+.11*max(0.,-d))*smoothstep(.0,.45,r);
    }else if(s<2.5){
      float n=fb(q*8.+startX);
      float f=fb(q*29.+n);
      float v=sin(a*11.+3.7*n+f*1.38);
      float cut=halo(v,24.)+halo(sin(a*23.+6.2*f),64.)*.32;
      float rift=halo(d+.17*(f-.5),54.)+.43*halo(d+.08+n*.22,67.);
      col=darkX*.46+midX*1.49*(cut+rift)+lightX*1.4*cut;
      alpha=(.28*n+cut+rift)*(1.-smoothstep(.67,.99,r));
    }else{
      float w=fb(q*4.2-t*.31);
      float glint=exp(-r*r*5.);
      col=mix(midX,lightX,glint*.64);
      alpha=glint*(.62+.44*w);
    }
    }
    alpha*=1.-smoothstep(.9,1.,r);
  `),g=r("Cores",5,42,`
    mv.xy+=unit*position.xy*aStart.w*1.44;
    uvX*=1.44;
    localX=vec3(modelViewMatrix[0].z,modelViewMatrix[1].z,modelViewMatrix[2].z)/max(.001,unit);
  `,`
    float r=length(q);
    if(r>1.44)discard;
    float z=sqrt(max(0.,1.-r*r));
    vec2 p=rot(.36*t+styleX.w)*q;
    float c=fb(p*3.+vec2(startX-t*.3,z*1.47+localX.x));
    float l=fb(10.*p+vec2(z*2.7,c*1.67)-t*.41);
    float d=r-1.+.11*(c-.5)*fluxX;
    float edge=halo(d,21.);
    float zone=1.-smoothstep(-.03,.026,d);
    float white=halo(d+.062*(l-.47),71.);
    #if CALDERA_DETAIL
      vec2 uv=rot(t*.18+1.47*z)*p;
      float mist=n2(uv*16.+vec2(c*3.1,l*2.7));
      float lace=d+.04*(l-.47)+.095*(mist-.28);
      white+=.57*ink(lace,.0047)+.42*halo(lace,39.);
      edge*=.73+.52*mist;
    #endif
    vec2 f=rot(z*3.1+2.*c-t*.7)*p;
    float g=fb(f*9.+vec2(1.6*l,t*.85));
    float threads=halo(g+.46*c-.68,32.);
    vec3 coat=midX*.89*edge+lightX*(.66*white+.63*threads*edge);
    if(s<.5){
      col=darkX*.4+midX*(.43+.64*c+.67*g*g)+lightX*(2.71*exp(-r*4.7)+.75*threads)*z;
    }else if(s<1.5){
      vec3 n=normalize(vec3(q,z)+vec3(l,c,g)*.26-.13);
      float diffuse=max(0.,dot(n,normalize(vec3(-.72,.42,.3))));
      float fissure=halo(l+.36*c-.67,98.)+.33*halo(c-.53,61.);
      col=vec3(.11,.097,.083)*(.18+.82*diffuse)*(.41+g)+darkX*.08;
      col+=((1.05+styleX.y)*midX+(.15+.54*styleX.y)*lightX)*fissure;
      coat*=.65;
    }else{
      float ripples=halo(sin(27.*r+12.*c+t),4.);
      col=darkX*.031+midX*(.17*ripples*edge);
      coat+=midX*.47*halo(d,6.);
    }
    alpha=zone+sat(edge*1.5+white)*(1.-smoothstep(1.,1.41,r));
    col+=coat;
    if(modeX<.5){
      float sky=dot(vec3(p,z),vec3(-.64,.72,.24));
      vec3 cel=mix(darkX*.29,midX,step(-.16,sky));
      cel=mix(cel,lightX,step(.66,sky));
      if(s>1.5)cel=mix(darkX*.18,midX*.47,step(.6,sky));
      col=mix(cel,vec3(.006,.007,.013),step(.931,r));
      col=mix(col,lightX,step(.994,r));
      alpha=1.-smoothstep(1.02,1.04,r);
    }else if(modeX<1.5){
      float angle=atan(p.y,p.x+.0001)+r*2.7;
      float brush=sin(angle*4.+c*4.+l*.87);
      float hull=r-1.+.084*(l-.59)+.08*brush;
      float light=.48+.68*dot(vec3(p,z),vec3(-.64,.51,.2))+.18*brush;
      col=mix(darkX*.47,midX,sat(light));
      if(s>1.5)col*=.24;
      col+=lightX*(.79*ink(hull,.032)+.47*ink(brush+.13,.103));
      col+=midX*.76*ink(hull+.11,.026);
      alpha=1.-smoothstep(-.01,.04,hull);
    }else if(modeX<2.5){
      float fine=fb(p*35.+c*2.+l*.81);
      float crag=fb(p*63.+vec2(l,c)+fine*.83);
      vec3 n=normalize(vec3(q,z)+vec3(fine,crag,c)*.32-.16);
      float daylight=sat(dot(n,normalize(vec3(-.68,.7,.34))));
      vec3 soot=mix(vec3(.016,.017,.021),darkX*.39+vec3(.137,.136,.128),daylight);
      vec3 stone=soot*(.12+1.23*crag+fine*.71);
      col=col*(s<.5?.71:.46)+stone*zone*(s>1.5?.15:1.);
      alpha=max(zone,alpha*.83);
    }
  `,{blend:!1}),Y=r("Light crowns",10,144,`
    mv.xy+=unit*position.xy*aStart.w;
  `,`
    float r=length(q);
    float core=exp(-31.*r*r);
    float veil=exp(-r*3.6)*(1.-smoothstep(.75,1.,r));
    float streak=styleX.w*exp(-abs(q.y)*121.-abs(q.x)*4.7);
    col=mix(midX,lightX,sat(core+streak))*(.36+1.86*core+1.92*streak);
    alpha=.42*veil+.67*core+streak;
    #if CALDERA_DETAIL
      if(s<3.&&modeX>1.5){
        vec2 axis=q/max(.001,r);
        float corona=n2(axis*13.+startX);
        float glint=pow(corona,5.)*veil;
        col+=lightX*glint*.81;alpha+=.67*glint;
      }
    #endif
    if(s>3.){
      float a=fb(q*3.7+startX-vec2(.18*t,t*.76));
      float b=fb(q*8.+a*1.6-vec2(.24*t,.16*t));
      col=mix(vec3(.062,.065,.067),midX*.39,sat(a+b-.36));
      alpha=smoothstep(.27,.94,a+.44*b)*(1.-smoothstep(.16,1.04,r));
    }
    if(modeX<.5){
      float spikes=length(q)*.91+sqrt(abs(q.x*q.y))*3.6;
      alpha=step(spikes,.63);
      col=mix(lightX,midX,step(.42,spikes));
    }else if(modeX<1.5)alpha*=.76;
    else if(modeX<2.5&&s<3.)alpha*=.48;
  `,{noise:!0}),j=r("Tory energii",7,172,`
    vec3 a=aStart.xyz,b=aFinish.xyz;
    vec3 c=.5*(a+b)+aHint.xyz;
    float f=uv.x,k=aParam.x;
    vec3 pos=mix(mix(a,c,f),mix(c,b,f),f);
    vec3 v=mat3(modelViewMatrix)*mix(c-a,b-c,f);
    vec2 side=normalize(vec2(-v.y,v.x)+vec2(.0001));
    float size=aStart.w;
    float pulse=max(0.,sin(f*3.14159265));
    float N=t*3.82+aParam.w;
    float amp=fluxX*size*pulse;
    float n=sin(f*13.+N)+.6*sin(f*24.-N*1.63)+.25*sin(f*41.+2.4*N);
    float curve=amp*n*(k<.5?.24:k>2.5?.54:0.);
    if(k>2.5&&k<3.5)curve+=amp*1.32*sin(f*9.+N);
    if(k>3.5)curve=0.;
    mv=modelViewMatrix*vec4(pos,1.);
    mv.xy+=unit*side*(size*position.y+curve);
    uvX.x=f;
    localX=vec3(length(b-a),size,aHint.w);
  `,`
    float f=q.x,d=abs(q.y),phi=styleX.w;
    float weight=styleX.y;
    float cap=smoothstep(.0,.06,f)*(1.-smoothstep(.93,1.,f));
    if(s<.5){
      float g=fb(vec2(f*5.-3.2*t,d*3.7)+phi);
      float y=q.y+.33*(g-.5)*fluxX;
      float w=fb(vec2(9.*f-t*6.,q.y*11.)+g*1.7);
      float plume=halo(y,4.2)*pow(g+.36,3.);
      float stripe=halo(y,22.);
      float tendril=halo(y-.31*sin(f*16.-t*4.+g*2.7),39.);
      float cloud=.29*halo(d,2.13)*w*w;
      if(modeX>1.5&&modeX<2.5){
        tendril*=.18;
        stripe*=.61;
        plume=halo(y,2.46)*pow(w+.31,3.);
      }
      float core=stripe+.69*tendril+cloud;
      #if CALDERA_DETAIL
        if(modeX>1.5){
          float fiber=n2(vec2(f*23.-t*5.,q.y*17.+phi)+w);
          float edge=y+.53*(g-.48)-.22*sin(f*15.+phi-t*3.2);
          float twist=ink(edge,.016)*(.38+.78*fiber);
          float filigree=halo(edge+.085*(fiber-.5),31.);
          plume*=.72+.57*fiber;
          core+=.33*twist+.34*filigree;
        }
      #endif
      if(modeX<1.5){
        float panel=.18+.085*sin(f*12.-t*9.+phi)+.045*sin(f*37.+t*9.);
        cloud=ink(y+.25*sin(12.*f+t*4.),.023);
        core=ink(y,panel)+.6*cloud;plume=ink(y,panel+.11);
      }
      alpha=cap*(core+.72*plume+.08*cloud);
      col=midX*(.69+plume)+lightX*core*2.33;
    }else if(s<2.5){
      bool blade=s>1.5;
      float boundary=blade?mix(.09,.194,smoothstep(.74,.77,f)):.94;
      boundary*=smoothstep(.0,blade?.118:.57,f);
      if(blade){
        boundary+=.71*max(0.,1.-abs(f-.795)*27.);
        boundary-=.126*smoothstep(.814,.86,f);
        boundary+=.097*max(0.,1.-abs(f-.966)*29.);
      }else{
        boundary*=1.-.33*f;
        boundary*=1.-smoothstep(.94,1.,f);
      }
      if(modeX<.5)boundary*=1.+.16*step(.6,f);
      float grad=fb(vec2(f*5.7,q.y*2.7)+phi);
      float ridge=blade?.0:.26*sin(phi)*boundary;
      float outline=ink(d-boundary,.018);
      float bevel=1.-smoothstep(-.012,.012+min(.18,fwidth(q.y)),q.y-ridge);
      float sharp=halo(q.y-ridge,22.);
      float split=halo(grad-.47,39.);
      float light=bevel*.34+.21*sharp+.37*split;
      col=mix(darkX*.92,midX*1.14,light)+lightX*(.83*outline+.38*sharp+.67*pow(grad,7.));
      if(blade)col+=midX*.35+lightX*.26*bevel;
      #if CALDERA_DETAIL
        if(modeX>1.5){
          float grain=n2(vec2(f*(blade?18.:38.),q.y*(blade?47.:21.))+phi);
          float spark=halo(grad-.62+grain*.14,35.);
          col*=.81+.34*grain;
          col+=lightX*(blade?sharp*.5:.19*spark);
        }
      #endif
      if(modeX<.5)col=mix(midX*.29,lightX,step(d,boundary*.46));
      float aa=clamp(.56*fwidth(d-boundary),.014,.18);
      alpha=1.-smoothstep(boundary-aa,boundary+aa,d);
    }else if(s<3.5){
      float filament=halo(q.y,8.82);
      #if CALDERA_DETAIL
        float fork=.28*sin(23.*f+phi+t*2.)*sin(f*3.14159);
        filament+=.38*ink(q.y+fork,.023)*n2(vec2(f*22.-t*3.,phi));
      #endif
      col=midX*1.1+lightX*filament*3.86;
      alpha=(filament*1.7+.23*halo(d,3.8))*cap;
    }else{
      float w=pow(max(0.,sin(3.141593*f)),.58);
      float g=fb(vec2(f*3.-t*2.,q.y*6.)+phi);
      float edge=modeX<1.5?.036:.27;
      float v=.29+.43*g;
      float crest=halo(q.y-v*w,21.);
      col=midX*(.68+g)+lightX*(.66*crest+1.65*halo(d,6.));
      alpha=cap*(1.-smoothstep(w*v-edge,w*v+edge,d))*(.36+g);
    }
    if(modeX<.5&&(s<.5||s>2.5)){
      float shape=sin(f*3.141593)*.52+step(.71,f)*.24;
      float radius=abs(q.y-.16*sign(sin(21.*f+phi)));
      vec3 cel=mix(lightX,midX,step(shape*.47,radius));
      col=mix(cel,vec3(.014,.007,.023),step(shape,radius));
      alpha=1.-smoothstep(shape+.103,shape+.12,radius);
    }
    alpha*=1.-smoothstep(.81,1.,d);
  `,{parts:(x===2?[74,54,34,21]:[48,38,27,17])[b],blend:!u}),P=h(78,G((t.density??1)*(u?180:x===2?1670:x===1?830:440))),V=r("Shard rain",11,P,`
    float age=phaseX,peak=aHint.x;
    float delay=aStart.w*.092;
    float a=aStart.x*6.2831853;
    float speed=aStart.y;
    float vertical=aStart.z;
    float fall=max(.0,age-peak-delay);
    float flight=sat(fall/(.213+.19*speed));
    float gather=1.-smoothstep(.0,peak+.04,age+delay*.35);
    float arc=a+gather*(1.9+3.1*speed)+flight*.46;
    float spread=(1.-exp(-4.3*flight))*(.69+4.21*speed);
    float radius=gather*(1.23+4.2*speed)+spread;
    radius+=aFinish.w*(1.-flight)*(.83+1.1*(1.-gather));
    float h=aHint.y*(1.-flight)*(1.-gather)+gather*(.23+vertical*5.8)+flight*(1.-flight)*(1.+16.*vertical*vertical);
    h+=(1.-flight)*(1.-gather)*(vertical-.18)*aFinish.w*3.;
    if(affinityX==3.)h+=.88*sin(arc*2.1)*flight;
    if(affinityX==8.)arc+=.84*sin(4.*age)*flight;
    if(affinityX==10.)h+=2.2*flight;
    vec3 p=vec3(cos(arc)*radius,max(.045,h),sin(arc)*radius*.68);
    vec3 d=vec3(cos(arc),(.5-flight)*vertical*3.4,sin(arc));
    if(flight<.0001)d=vec3(-sin(arc)*radius-cos(arc),.41-vertical,cos(arc)*radius-sin(arc));
    p.xz+=windX*.055*(gather+flight);
    mv=modelViewMatrix*vec4(p,1.);
    vec2 x=normalize((mat3(modelViewMatrix)*d).xy+.0001);
    float scale=.0035+.009*aFinish.y*aFinish.y;
    float trail=(.48+gather*1.7+(1.-flight)*4.2);
    if(modeX<.5){scale*=4.68;trail*=.87;}
    if(modeX>.5&&modeX<1.5)trail*=2.6;
    if(modeX>1.5&&modeX<2.5)trail*=.55;
    mv.xy+=scale*unit*(x*position.x*trail+vec2(-x.y,x.x)*position.y);
    styleX.z=(1.-smoothstep(.22,1.,flight))*(.38+.66*aFinish.z)*(.72+.28*sin(t*9.1+a*59.));
    localX=vec3(aFinish.xyz);
  `,`
    float r=dot(q,q);
    float core=modeX<.5?step(abs(q.x)+abs(q.y),.8):exp(-4.*r);
    col=mix(midX,lightX,localX.y)*(.74+1.65*core);
    alpha=core;
  `,{noise:!1}),{peak:$,height:q,shards:L,bend:le}=ls(t,ie);for(let se=0;se<P;se++)V.write([ie(),ie(),ie()],[ie(),ie(),ie()],ie()*.98+.018,1,1,1,0,ie()**3,[$,q,0]);V.finish(),i.pop();let ee=u,ne=t.style==="stylized",ue=t.style==="natural",fe=ue?.73:ee?.93:1,y=(x===2?1:.8)*(.66+.34*w(1.7,t.density??1)),I=o%2?1:-1,H=(se,ye,K=1,pe=0,te=1,J=0)=>g.write(se,E,ye,pe,te,K,J),Q=(se,ye,K=1,pe=.17)=>Y.write(se,E,ye,0,0,K,pe),ce=(se,ye,K,pe=1,te=0,J=0,re=E)=>j.write(se,ye,K*(ee?1.32:ne?1.13:ue?.81:1),te,1,pe,J,0,re),ge=(se,ye,K,pe=1,te=0,J=0)=>C.write(se,ye,K,te,0,pe,J),we=(se,ye,K,pe,te)=>ge(se,ye,K,pe*(ue?.38:1),ue?1:0,te),Me=(se,ye=1,K=U)=>ge(K,N,se,ye,3),Te=(se,ye,K=3.9,pe=1,te=N)=>{ye<=0||ye>=1||ge(se,te,K*A(ye),pe*(1-ye)*1.23,1,.65*ye)};function qe(se,ye,K=1,pe=1){if(ye<0||ye>1)return;let te=pe*(1-ye);Q(se,K*(.59+2.42*A(ye*4)),te*(.48+Pe(ye)*1.27),.37);let J=[se[0],.047,se[2]];Me(K*3,te*.75,J),Te(J,ye*1.1,K*2.8,te),K>.71&&(ge(J,N,K*2.6*A(ye*6),te*.93,2,0),Te(J,ye*1.27-.23,3.7*K,te*.73))}let Pe=se=>d(-6*se);function Ve(se,ye,K=1,pe=26){if(ye<=0||ye>=1)return;let te=h(6,G(pe*y));for(let J=0;J<te;J++){let re=L[J%48],he=J*2.39996+I*.06,de=T(ye-re[1]*.047),me=(1-d(-de*5.4))*K*(1.3+re[0]*2.91),ve=l(he)*me*(.47+.46*re[3]),xe=X(se,f(he)*me,ve+3.9*de*(1-de)*re[2],me*.77*(re[1]*2-1));xe[1]=h(.073,xe[1]);let be=R(se,xe,.28+.66*A(de*1.23));ce(be,xe,(.043+re[2]*.147)*K,(1-de)**2*(.64+.62*re[0]),ne?4:o===2?3:0,J*3.8),re[2]>.77&&Q(xe,.17+.28*re[1],1-de,.1)}}function _e(se,ye,K){if(ye<=0||ye>=1)return;let pe=(1-ye)**1.37;if(o===3||o===6)for(let te=0;te<4;te++)Te(o===3?se:U,ye*1.4-te*.092,4.14+te*.31,.78,o===3?[f(te),.25+te*.09,l(te)]:N);else if(o===5){let te=l(M*ye)*1.4;H(X(U,0,1.29,0),te,pe,2),ge(se,W,3.2*(1-ye),pe,1,K)}else if(o===8)for(let te=0;te<3;te++)we(X(se,0,te*.57,0),[.13*f(K),1,.21*l(K)],2+ye*1.6,pe,K*I+te*.7);else if(o===7)ge(U,N,5*A(ye*6),pe*1.36,2,1.58);else for(let te=0;te<13;te++){let J=L[te],re=v*te/13,he=1.6+1.66*J[0],de=oe(re,he,.07,.63),me=(.51+1.9*J[1])*l(M*T((ye-J[2]*.14)*1.17)),ve=X(de,f(re)*me*.28,me,l(re)*me*.28);if(o===1)ce(ve,de,.094+J[3]*.28,pe,1,re);else if(o===2)ce(se,ve,.069,pe,3,re,[.21,.97,0]);else if(o===9||o===4)ce(X(de,0,3.2*Pe(ye),0),X(ve,0,.78,0),.38,pe,o===9?2:0,re);else if(o===10)ce(de,ve,.164,pe,4,re,[l(K+re)*.81,.47,f(re)]);else{let xe=R(se,ve,T(ye*3));ce(R(de,xe,.44),xe,.093,pe,4,re,[.21*l(re),.73,.14]),o===0&&Q(xe,.47,pe*.56)}}}let We=a===0||a===2?Do(s,t,o):null,ze=[(se,ye,K,pe)=>{We.moons(se,ye,pe);let te=[0,2.6,0],J=se-pe;if(Q(te,2.67,S(se,pe,.024)*1.5,1),J>0)for(let re=0;re<20;re++){let he=re*2.4,de=L[re],me=A(J/.23)*(.55+3.26*de[0]),ve=[(de[1]-.5)*me*.74,2.6+f(he)*me,l(he)*me];ce(R(te,ve,.58),ve,.027+.11*de[2],1-m(J/.18),o===2?3:1,he)}Ve(te,(se-pe)/.39,1.36,37),qe(te,(se-pe)/.43,1.6),Te(te,(se-pe)/.29,4.6,.41,[.18,.71,.67])},(se,ye,K,pe)=>{for(let re=0;re<5;re++){let he=K(re*.046,.76-re*.041),de=5.81-re*.83,me=(3.91-re*.49)*A((se-re*.046)*4.6);we([0,de,0],[.1*l(ye+re),1,.13],me,he,I*ye*(re%2?.6:-.6)),re>0&&ce([0,de,0],[0,de+.89,0],.37,he);for(let ve=0;ve<3;ve++){let xe=ye*.6+ve*v/3+re*.42;Q(oe(xe,me*.833,de),.74,he,.38)}}let te=[0,5.87,0],J=A((se-.27)/.27);ce(te,R(te,U,J),1.17,K(.27,.83),0,ye),Q([0,5.72,0],2.42,K(.13,.74),.66),qe(U,(se-pe)/.46,1.68),Ve(U,(se-pe)/.41,1.2)},(se,ye,K,pe)=>{We.begin(ye,se);let te=G(y*21);for(let de=0;de<te;de++){let me=L[de],ve=(se-.39*me[0]-.01)/.279;if(ve<0)continue;let xe=[(me[1]-.5)*8.71,.075,(me[2]-.5)*5.7],be=.115+.256*me[3];if(ve<1){let Se=We.fall(de,ve,me,xe,I);We.stone(Se,be,ye,de);let Ae=We.fall(de,h(0,ve-.34),me,xe,I);ce(Se,Ae,be*(o===6?1.39:1.06),.79,o===2?3:0,de,[.26*l(de),.18*f(ye+de),.29]),F&&ce(Se,X(Ae,.38*l(de),-.29,.25*f(de)),be*.27,.55,0,de+3)}qe(xe,(ve-1)*1.6,be*1.88)}let J=m((se-.35)/.32),re=[-2.67*I,6.55,-.86],he=R(re,U,J);We.stone(he,.93*K(.32,.71),ye,11),ce(re,he,.53,K(.35,.69),0,2,[.24,.59,-.57]),qe(U,(se-pe)/.33,1.87),Ve(U,(se-pe)/.32,1.23)},(se,ye,K,pe)=>{for(let J=0;J<15;J++){let re=v*J/15,he=.27+J*.014,de=(1-T((se-he)/.124)**2)*(3.66+.48*f(3*re)),me=oe(re+.85*I*(1-m(se/.4)),2.81,.048,.73),ve=X(me,0,de,0);ce(ve,X(ve,.43*f(re),1.87,.43*l(re)),.63,K(.009*J,.83),2,re),Q(ve,.65,K(.036,.63),.14),qe(me,(se-he-.124)/.23,.56)}let te=[0,4.35*(1-T((se-.46)/.18)**2),0];ce(te,X(te,0,4.35,0),1.32,K(.36,.86),2),ce(te,[0,6.17,0],.59,K(.38,.69)),qe(U,(se-pe)/.36,1.64),Ve(U,(se-pe)/.31)},(se,ye,K,pe)=>{let te=[0,2.8,0],J=K(0,.68),re=(.32+1.24*m(se/.39))*(1-m((se-.52)/.13));H(te,re,1,2);for(let he=0;he<4;he++)ge(te,[.18,.88,.27+he*.09],re*(1.64+he*.41),J*.72,1,ye*.87+he);for(let he=0;he<26;he++){let de=L[he],me=ye*I*(.36+de[1]*.83)+he*2.399,ve=1-m((se-.15*de[3])/(.64-.15*de[3])),xe=(2.51+2.48*de[1])*ve,be=X(te,xe*f(me),ve*(de[2]-.5)*4,xe*.51*l(me));ce(be,X(be,.44*l(me),.69*ve,.41*f(me)),.217*ve,J,1,me),he%3===0&&ce(be,te,.21,J,4,me,[l(me),1.26*de[2],f(me)])}Q(te,3.54,S(se,.65,.061)*1.83,.77),Ve(te,(se-pe)/.35,1.13,32),Te(te,(se-pe)/.28,5.3,1.19,W)},(se,ye,K,pe)=>{let te=[0,3.21,0],J=K(0,.82);H(te,1.57,J,0),H([3.62*I*(1-m(se/.54)),3.21,.26],1.61,J,2),we(te,W,2.78,J,ye*.26);for(let re=0;re<24;re++){let he=ye*.22+re*v/24,de=K(.015*re,.79);ce(X(te,1.63*f(he),1.63*l(he),0),X(te,(1.8+L[re][1])*f(he),(1.8+L[re][1])*l(he),.02),.096,de,4,re)}ce([-5.22,3.21,.1],[5.22,3.21,.1],.38,K(.49,.81),0,1.2),Q(te,2.97,K(.46,.79),1.25),Ve(te,(se-pe)/.4,1.32),Te(te,(se-pe)/.43,5.42,1.24)},(se,ye,K,pe)=>{for(let J=0;J<7;J++){let re=J*M/6,he=[4.26*f(re),1.31+3.68*l(re),-.8],de=[-.4*f(re),-.33*l(re),1],me=K(.036*J,.79-J*.018);we(he,de,1.16,me,ye*I*(J%2?1:-1)),H(he,.31*me,1,0),Q(he,1.23,me);let ve=.29+.04*J;ce(he,R(he,U,A((se-ve)/.092)),.38,K(ve,.765),0,J)}let te=K(.27,.75);we(U,N,3.7,te,ye*.7),Q(U,2.54,te,.66),Ve(U,(se-pe)/.39,1.37),qe(U,(se-pe)/.38,1.51)},(se,ye,K,pe)=>{let te=m(se/pe),J=K(0,.73),re=.29+4.06*te,he=[0,re,0];for(let de of[-1,1]){let me=U;for(let ve=1;ve<=16;ve++){let xe=ve/16,be=ye*2.8+xe*v*1.67,Se=l(M*xe)*de*(2.15-.67*te),Ae=[f(be)*Se,re*xe,l(be)*Se];ce(me,Ae,.31,J,4,ve),ve%3===0&&Q(Ae,.81,J*.66),me=Ae}}H(he,.38+.71*te,J,0),we(he,N,1.42+te,J,ye),Te(he,(se-pe)/.29,4.1,1,W),Ve(he,(se-pe)/.3,1.24)},(se,ye,K,pe)=>{for(let J=0;J<23;J++){let re=J*v/23,he=oe(re,3.75,.026,.55),de=.21*L[J][0],me=A((se-de)/.25),ve=m((se-.36)/.27),xe=.38+2.63*me+L[J][1],be=oe(re,4.43-3.97*ve,xe*me,.57);ce(be,he,.39+.26*L[J][2],K(de,.83),1,re),qe(he,(se-de)/.33,.41)}let te=4.94*A((se-.22)/.42);ce([0,te,0],U,1.24,K(.16,.88),1,ye*.21),we([0,te*.74,0],N,2.86,K(.29,.83),ye*.24),Ve([0,3.73,0],(se-pe)/.36,1.16),qe(U,(se-pe)/.37,1.66)},(se,ye,K,pe)=>{let te=m((se-.23)/.42);for(let re=0;re<12;re++){let he=re*v/12,de=oe(he,3.41,.03,.69),me=oe(he,3.41*(1-te),A((se-.018*re)*4)*(5.17-2.24*te),.69);ce(de,me,.26,K(.018*re,.84),0,he,[te*2.21*f(he),te*2.11,te*2.21*l(he)]),Q(me,1.07,K(.015*re,.74),.19),re%3===0&&we(de,N,1.26,K(.05,.81),ye*.43)}we(U,N,4.11,K(0,.83),ye*.38);let J=[0,2.91,0];H(J,te*.87,K(.44,.8),2),Ve(J,(se-pe)/.35,1.09),Te(J,(se-pe)/.32,4.64,.97,W)},(se,ye,K,pe)=>{for(let te=0;te<9;te++){let J=te*v/9,re=[(te-4)*1.06,.042,1.32*l(J*2)],he=te*.037,de=.199+te*.04;we(re,N,1.25,K(he,de+.18),ye*I+J);let me=X(re,.18*f(J),.13+3.4*A((se-de)/.11),.18*l(J));ce(re,me,.37,K(de,de+.19),0,J),ce(me,[0,1.17,0],.12,K(.424+te*.018,.67),3,te),qe(re,(se-de)/.211,.53)}H([0,1.17,0],.68,K(.44,.68),0),qe(U,(se-pe)/.34,1.49),Ve([0,1.17,0],(se-pe)/.31)},(se,ye,K,pe)=>{let te=m((se-.42)/.24),J=K(0,.72),re=[0,2.71,0];for(let de of[-1,1]){let me=X(re,0,de*2.45*f(te*M),l(te*M)*de*2.45),ve=[0,f(te*M),l(te*M)];we(me,ve,3.4,J,ye*de);for(let xe=0;xe<12;xe++){let be=xe*v/12+I*ye*.61,Se=X(me,2.58*f(be),-2.58*l(be)*ve[2],2.58*l(be)*ve[1]);ce(Se,re,.135,J,4,be);let Ae=R(Se,re,.52+.42*l(se*6+be));ce(Ae,X(Ae,.14,.38,0),.14,J,1,be)}}let he=X(re,0,-2.62*T((se-.53)/.15)**2,0);H(he,.71,K(0,.73),1,se),qe(U,(se-pe)/.32,1.69),Ve(U,(se-pe)/.31)},(se,ye,K,pe)=>{let te=m(se/.74),J=K(0,.81),re=[-3.63+7.26*te,5.47,-.74],he=[-4.3+8.56*te,.04,1.48*l(te*M*5)];we(re,[0,.82,.59],1.44,J,-ye),H(re,.47,J,1,1.71),ce(re,he,.54,J),we(he,N,1.56,J,ye),Q(he,1.83,J,.39);for(let me=0;me<13;me++){let ve=me/12,xe=[-4.3+8.56*ve,.05,1.48*l(ve*M*5)];qe(xe,(te-ve)/.28,.58),ve<te&&ge(xe,N,.84,K(0,.84),2,ye*.06)}let de=[4.21,.06,0];qe(de,(se-pe)/.3,1.51),Ve(de,(se-pe)/.28,1.09)},(se,ye,K,pe)=>{let te=m(se/pe),J=K(0,.72);for(let re=0;re<3;re++){let he;for(let de=0;de<=17;de++){let me=de/17,ve=I*(ye*1.26-2.81*me)+re*v/3,xe=(1.34+2.66*l(M*te))*(1-m((te-.67)*3.1-me*.61)),be=oe(ve,xe,.14+(1-te)*3.73+1.02*(1+f(2*ve))*me,.72);he&&ce(he,be,.38*(1-me)+.061,J,4,de),de===0&&(H(be,.34,J,0),Q(be,1.14,J)),he=be}}we(U,N,3.46,K(.19,.74),ye*.71),qe(U,(se-pe)/.32,1.58),Ve(U,(se-pe)/.33,1.41)},(se,ye,K,pe)=>{let te=m(se/.42);for(let J=0;J<21;J++){let re=J*2.39996,he=L[J],de=.18+te*(.69+he[0]*2.46)+3.79*T((se-.48-he[1]*.093)/.23)**2,me=K(he[1]*.12,.73+he[2]*.031),ve=oe(re+I*.42*ye*(1-te),1.02+2.89*he[2],de,.67);H(ve,.17+he[3]*.27,me,1,te),ce(ve,X(ve,0,-w(de-.03,1.84),0),.14,me,0,J),J%4===0&&qe([ve[0],.03,ve[2]],(se-he[1]*.14)/.28,.51)}we(U,N,4.46,K(.01,.84),-ye*.3),ce(U,[0,6.1,0],1.17,K(.43,.88),0),Ve([0,3.47,0],(se-pe)/.33,1.46),Te(U,(se-pe)/.35,4.67)},(se,ye,K,pe)=>{let J=[0,.03+3.54*(1-T((se-.31)/.24)**3),0],re=X(J,0,5.87,0);we([0,4.41,-.09],W,2.79,K(0,.78),ye*.23),ce(J,re,2.48,K(0,.81),2),ce(X(J,0,.4,0),re,.23,K(0,.85),0),Q(J,1.93,K(.13,.68),.72),qe(U,(se-pe)/.45,1.55),ce([-4.72,.23,0],[4.72,.23,0],.54,K(.57,.74)),Ve([0,1.98,0],(se-.71)/.29,1.36,34),Te(U,(se-.71)/.29,5.19)},(se,ye,K,pe)=>{let te=K(.03,.71),J=[0,2.44,0],re=1-m((se-.47)/.16),he=[];for(let de=0;de<11;de++){let me=de*v/11+ye*.23,ve=X(J,4.32*f(me)*re,2.27*l(me)*re,1.28*f(3*me)*re);he.push(ve),Q(ve,1.43,K(de*.02,.68),.74),H(ve,.148,K(de*.02,.67),0)}for(let de=0;de<11;de++)ce(he[de],he[(de+4)%11],.088,K(.072+de*.021,.69),0,de),de%2===0&&ce(he[de],J,.113,K(.28,.69),3,de);we(J,W,2.16,te,ye),ce(J,U,.99,K(.56,.78)),Ve(J,(se-pe)/.36,1.31),qe(U,(se-pe)/.37,1.37)},(se,ye,K,pe)=>{for(let te=0;te<18;te++){let J=G(te*.5),re=te%2?1:-1,he=J*.041,me=[re*(.84+2.87*l(J*.36)),.049,2.32-J*.58],ve=K(he,he+.43),xe=(1.79+L[J][1]*2.53)*A((se-he)*7.4),be=X(me,re*.44,xe,0);ge(me,N,1.58,ve,2,ye*.07),ce(me,be,.39,ve,0,J),Q(be,.84,ve),qe(me,(se-he)/.33,.46)}ce(U,[0,6.2,0],1.73,K(.43,.79)),Ve(U,(se-pe)/.34,1.57,42),qe(U,(se-pe)/.34,1.81)},(se,ye,K,pe)=>{let te=[0,2.91,0],re=(.63+1.27*m(se/.39))*(1-m((se-.39)/.17))*(.91+.09*l(ye*9.6));H(te,re,1,0);for(let he=0;he<3;he++){let de=he*v/3+ye*.42;ge(te,[f(de),.61,l(de)],1.26*re,K(0,.59),1,ye*he)}Q(te,3.48,S(se,pe,.078)*1.36,.87);for(let he=0;he<25;he++){let de=v*he/25,me=A((se-pe)/.34),ve=4.72*me,xe=X(te,f(de)*ve,l(de)*ve*.69,L[he][1]*me*2.4);ce(te,xe,.11+L[he][3]*.21,K(pe,.89),4,he,[l(de)*.41,f(de)*.31,0])}Ve(te,(se-pe)/.44,1.35,34);for(let he=0;he<3;he++)Te(te,(se-pe-he*.051)/.33,4.22+he*.48,1.14,[.36*he,.19*he,1])},(se,ye,K,pe)=>{let te=[0,3.51,-.66],J=K(0,.73);H(te,1.54,J,2),we(te,W,2.66,J,ye*.28);for(let he=0;he<9;he++){let de=he*M/8,me=[4.34*f(de),1.16+4.48*l(de),-1.11],ve=K(he*.023,.66+he*.012);we(me,W,.89,ve,-ye+he);let xe=[me[0]*.78,.036,.13],be=R(me,xe,T((se-.19-he*.028)/.18)**2);ce(be,X(be,.4*f(de),2.11,0),.56,ve,2),ce(me,be,.19,ve),qe(xe,(se-.37-he*.028)/.26,.5)}let re=[0,1.3,.03];for(let he of[-1,1])ce([he*4.85,5.63,.02],re,1.01,K(.49,.78),0,he);Q(re,3.1,K(.54,.77),.79),we(U,N,4.02,K(.21,.88),-ye*.43),Ve(re,(se-pe)/.33,1.4,42),qe(U,(se-pe)/.32,1.78)}],ke=co(s,t,[{point:[0,q,0],at:$,power:1,ground:q<.57}],ae);return(se,ye=0,K=0)=>{let pe=T(se/(t.duration||6)),te=T(pe+le*l(pe*v)),J=(de,me)=>m((te-de)/.073)*(1-m((te-me+.083)/.083)),re=se+D.startX.value;D.clockX.value=re,ke(te,ye,K),D.phaseX.value=te,D.windX.value.set(ye,K),D.vitalX.value=fe*m(te/.043)*(1-m((te-.874)/.126));for(let de of i)de.n=0;ze[a](te,re,J,$);let he=[0,q,0];if(_e(he,(te-$)/(1-$),re),Me(3.21,J(0,.94)*.39),ue){let de=m((te-$+.12)*7.4);for(let me=0;me<12;me++){let ve=v*me/12,xe=L[me],be=oe(ve,.36+(1.46+xe[1]*2.05)*de,.08+(xe[0]+.43)*de,.69);Y.write(X(be,ye*.116*de,0,K*.116*de),E,(.31+1.24*de)*(.51+xe[2]),4,0,J(.03,.96)*(.16+.51*de))}}else if(ee){let de=l(M*T((te-$+.05)/.21));for(let me=0;me<20;me++){let ve=me*v/20,xe=de*(3.25+L[me][1]*1.42),be=X(he,xe*f(ve),xe*l(ve)*.76,L[me][0]*.27);ce(R(he,be,.29),be,.24*de,de,4,me)}}else if(ne)for(let de=0;de<8;de++){let me=re*.59+de*v/8,ve=oe(me,3.8,.24+L[de][2]*.94,.72),xe=oe(me+1.63,3.44,2.52+L[de][1],.72);ce(ve,xe,.34,J(.01+de*.031,.78+de*.018)*.61,4,de,[.92*f(me),.13,.77*l(me)])}for(let de of i)de.finish()}}var rl={cut:.16,impact:.22,blast:.36,wave:.34,quake:.4,splash:.25},Zs=s=>Math.min(1,Math.max(-1,s)),ea=()=>{};function Ks(s){if(s.loop)return[];let t=[],e=(o,l,f,p=0,c=0)=>{if(!(o>0&&o<1)||f<.2)return;let d=Math.min(1.5,f);t.push({at:o,type:l,power:d,span:rl[l]*(.7+.3*d),x:Zs(p),y:Zs(c)})};if(s.kind==="cataclysm"){let o=s.variant??s.id-1501,l=Math.floor(o/12),f=o%12===6,{peak:p,height:c,bend:d,shards:n}=ls(s),h=v=>{let T=v;for(let m=0;m<4&&d;m++){let A=T*2*Math.PI;T-=(T+d*Math.sin(A)-v)/(1+d*2*Math.PI*Math.cos(A))}return T},w=(v,T,m=0)=>e(h(v),f?"splash":"impact",T,m,-.9),G=["blast","quake","quake","impact","blast","wave","quake","blast","quake","wave","quake","impact","blast","impact","wave","impact","blast","quake","blast","blast"][l],M=[1.29,1.08,1.49,1.18,1.33,.87,1.17,1.19,1.09,.93,1.17,1.12,1.1,1.11,1.12,1.27,1.14,1.43,1.5,1.47][l];if(e(h(p),f&&c<.5?"splash":G,M,l===12?.93:0,(c-2.1)*.52),l===2)for(let v=0;v<11;v++)w(.289+.39*n[v][0],.25+.24*n[v][3],2*n[v][1]-1);else if(l===3)for(let v of[0,6,12])w(.394+v*.014,.42,Math.cos(v*2*Math.PI/15));else if(l===8)for(let v=0;v<23;v+=3)w(.21*n[v][0],.31,Math.cos(v*2*Math.PI/23));else if(l===10)for(let v=0;v<9;v+=3)w(.199+v*.04,.44,(v-4)*.25);else if(l===12)for(let v of[.1666666667,.5,.8333333333])w(.74*(.5-Math.sin(Math.asin(1-2*v)/3)),.45,2*v-1);else if(l===14)for(let v=0;v<21;v+=4)w(.14*n[v][1],.32);else if(l===15)e(h(.71),"blast",1.33,0,.34);else if(l===17)for(let v of[2,5,8])e(h(.041*v),"quake",.46,0,.64);else if(l===19)for(let v of[0,4,8])w(.37+.028*v,.5,Math.cos(v*Math.PI/8))}else if(s.kind==="rift"){let o=Math.floor((s.variant??s.id-2501)/10);if(o===1&&e(.255,"cut",.65,.74,.68),o===3)for(let l of[1,2])e(Math.PI*(.5+2*l)/27,"wave",l===1?.46:.39);o===5&&e(.83,"wave",.52,-.41,-.32),o===7&&(e(.255,"wave",.66,.22,.61),e(.83,"wave",.37,-.21,-.43))}else if(["frontier","prism","psyche"].includes(s.kind)){let o=Ws(),l=s.element==="Woda",f=(c,d=o.G,n=1,h=[0,0],w)=>{let G=d[1]<.3,M=l&&G?"splash":w||(n>1.3?"blast":G&&n>1.08?"quake":"impact");e(c/100,M,n*(G?.79:.69),h[0]*.28+d[0]*.27,G?-.93:h[1]*.26+(d[1]-2.12)*.41)},p={...o,hit:f,random:()=>.5,path:ea,arc:ea,line:ea,circle:ea,spiral:ea,zap:ea,puff:ea,solid:ea,rock:ea,dust:ea,fissure:ea,wall:ea,lasso:ea,eddy:ea,slide:ea,panel:ea,burst:(c,d,n=1)=>f(c,d,n*1.14,void 0,"quake"),roar:(c,d,n,h=1)=>f(c+15,n,h,[n[0]-d[0],n[1]-d[1]],n[1]<.3?"impact":"wave")};s.kind==="frontier"?Es(s.variant??s.id-3001,p):s.script&&(s.kind==="prism"?Os:Xs)(s.script,p)}let a=[];for(let o of t.sort((l,f)=>f.power-l.power)){let l=s.kind==="cataclysm"?.365:.185,f=a.find(p=>Math.abs(p.at-o.at)*(s.duration||3)<l);f?Math.abs(f.at-o.at)<.004&&(f.x=(f.x+o.x)*.5,f.y=(f.y+o.y)*.5):a.push(o)}return a.sort((o,l)=>o.at-l.at)}var Js={pyre:[[0,.392],[.126,.463],[.29,.49],[.531,.469]],ritual:[[0,.516],[.185,.553],[.387,.505],[.627,.373]],mythos:[[0,.435],[.155,.485],[.338,.517],[.579,.421]]};function nl(s){return s>=50&&s<=59?[.365+.017*(s-50),.21]:null}var cs=.23,Qs=.55,ei={meteor:[.39,"impact",1.04,.34,-.68,-.89],bolt:[.39,"impact",.58,.2,0,-1],jet:[.39,"impact",.39,.18,0,-1],cannon:[.39,"blast",.96,.29,.12,-.45],bladeRain:[.5,"impact",.67,.26,.12,-.91],detonate:[.13,"blast",1.29,.48,.12,.48],burst:[.16,"blast",.72,.29,0,.7],blast:[.19,"blast",.68,.22,.21,.63],rupture:[.14,"impact",.53,.22,.36,.24],shock:[.19,"wave",.52,.32,0,-.7],wavefront:[.32,"wave",.48,.29,0,.48],teeth:[.13,"quake",.42,.34,0,.86],prongs:[.31,"cut",.56,.16,.29,-.88],scythe:[.3,"cut",.42,.14,-.96,-.24],sweep:[.24,"cut",.51,.17,1,.08]};function Ga(s,t,e,a,o=0,l=0){return{at:s,type:t,power:e,span:a,x:o,y:l}}var ll=new Set([49,217,221,377,381,382,402,416,418,506,617,653,797,854,884,968]),cl=new Set([3203,3207,3217,3220,3227,3235,3259,3261,3264,3269,3277,3294,3298,3635,3636,3653,3664,4212,4213,4217,4221,4228,4229,4242,4245,4247,4248,4249,4250,4263,4267]),fl=new Set([305,330,337,488,629,646,696,707,730,736,743,755,826,875,879,950,983,996]),pl=new Set([299,311,314,316,339,344,523]),dl=new Set(["lance","zig","bite","spear","drill","rake","cut","chain","refract"]),hl={crater:["quake",1.02,.46],wall:["quake",.81,.36],lava:["blast",.97,.41],cuts:["cut",.67,.22],rift:["cut",.78,.31],cross:["impact",.65,.27],prison:["impact",.58,.25],fence:["impact",.51,.17],wave:["splash",.43,.31],shard:["impact",.44,.24],crown:["impact",.53,.21],net:["impact",.38,.18]};function ml(s){let t=hl[s.impact];if(!t||!dl.has(s.flight)&&!["crater","wall","lava","wave","cuts"].includes(s.impact))return[];let[e,a,o]=t,l=s.flight==="rake"?Math.sin(Qs*15):s.flight==="bite"?-.5:e==="cut"?.86:.08,f=[Ga(Qs,e,a,o,l,-.72)];return(s.impact==="wall"||s.impact==="crater")&&s.duration>=4.8&&f.push(Ga(.65,"wave",a*.41,.33,-l*.4,.66)),f}function ti(s){if(!s||s.main===!1||s.loop)return[];let t=s.id,e=s.style==="stylized"||s.style==="toon"||s.style==="cartoon";if(s.kind==="babylon")return ml(s);if(s.kind==="burst"){if(fl.has(t))return[];let f=e?.082:.038;return t===418?[0,1,2].map(p=>Ga(f+p*(e?.15:cs),"blast",[.81,.94,1.08][p],.23,p-1,.61)):ll.has(t)?[Ga(f,t===49?"quake":"blast",t===377?1.31:1.04,.38,.16,.84)]:[Ga(f,"impact",.46,.17,.31,.52)]}if(s.kind==="sparks"&&pl.has(t))return[Ga(e?.05:.07,"impact",.24,.11,.73,.11)];if(s.kind==="dust"&&[27,34,47].includes(t))return[Ga(.068,"impact",.19,.15,t===34?.92:0,-.74)];if(!Object.hasOwn(Js,s.kind)||typeof s.score!="string")return[];if(s.score.includes("heal")&&!s.score.includes("detonate")&&t!==3279||t>=3641&&t<=3650||t>=4231&&t<=4240||cl.has(t))return[];let a=s.kind==="pyre"&&nl(s.variant),o=Js[s.kind],l=[];for(let[f,p]of s.score.split(" ").entries()){let[c,d]=o[f],n;for(let w of p.split("+")){if(!Object.hasOwn(ei,w)||f===0&&!["meteor","detonate","sweep","prongs"].includes(w)||w==="jet"&&!s.score.includes("blast")&&!s.score.includes("burst"))continue;let[G,M,v,T,m,A]=ei[w],S=c+d*G;if(a&&S>a[0]){let[k,u]=a;S=k+u+(S-k)*(1-k-u)/(1-k)}(!n||v>n.power)&&(n=Ga(S,M,v,T,m,A))}if(!n)continue;let h=l.at(-1);h&&(n.at-h.at)*s.duration<.29?h.power<n.power&&(l[l.length-1]=n):l.push(n)}return l}var zo=s=>s==="ink"?"cinematic":s==="cartoon"?"toon":s;var ai=s=>s==="toon"||s==="cartoon";var{abs:cc,PI:ps,min:Go,max:No,sin:da,cos:ka,sqrt:fs}=Math,ds=2*ps,eo=24,Qa=(s,t,e)=>Go(e,No(t,s));function Na(s){return!!(s.target&&s.target!=="none")}var Uo=s=>Na(s)||s.aim&&s.aim!=="formation"||s.count>10||["barrage","pincer","cascade","serpent","bow","sweep"].includes(s.pattern),To=s=>[12,20,29].includes(s.variant)&&(!s.arrow||s.arrow==="native"),Mo=[2.19,2.61,-.12],hs=2.36;function ms(s,t,e){let a=["honeycomb","sigil","lattice"].includes(e)?.325*(1-(s*s+t*t)/hs**2):0;return[Mo[0]+.8*s-.6*a,Mo[1]+t,Mo[2]+.6*s+.8*a]}function si(s,t,e){let a=s^Math.imul(t+1,73244475)^Math.imul(e+13,668265261)|0;return a=Math.imul(a^a>>>16,2146121005),a=Math.imul(a^a>>>15,2221713035),((a^a>>>16)>>>0)/4294967296}function ul(s,t,e,a){if(e<=1)return 0;let o=t/(e-1);return s==="pairs"&&e>2?(Math.floor(t/2)+.113*(t%2))/(Math.floor((e-1)/2)+.113*((e-1)%2)):s==="salvos"&&e>3?(Math.floor(t/3)+.077*(t%3))/(Math.floor((e-1)/3)+.077*((e-1)%3)):s==="accelerate"?1-(1-o)**1.89:s==="jitter"&&t!==0&&t!==e-1?(t+.86*(si(a,t,31)-.5))/(e-1):o}function vl(s,t,e,a){let o=t*2.39996323+.48,l=(s.spread??.68)*2.12,f=e>1?t/(e-1):.5,p=(s.aimX||0)*2,c=(s.aimY||0)*2;switch(s.aim){case"focus":break;case"cross":{let n=t%4*ps/2+ps*.25;p+=ka(n)*l*.75,c+=da(n)*l*.75;break}case"sweep":p+=l*(f*2-1),c+=l*(f-.5)*.8;break;case"whorl":p+=l*ka(o)*fs(f),c+=l*da(o)*fs(f);break;case"cluster":case"scatter":{let n=l*fs(a(1))*(s.aim==="cluster"?.43:1);p+=n*da(ds*a(2)),c+=n*ka(ds*a(2));break}default:e>1&&(p+=ka(o)*l*.73,c+=da(o)*l*.73)}if(["glass","frost"].includes(s.target))return[Qa(p,-2.14,2.14),Qa(c,-2.14,2.14)];let d=2.14/No(2.14,Math.hypot(p,c));return[p*d,c*d]}function gl(s){let t=Qa(s.count|0,1,eo),e=Qa(s.interval||0,0,.25),a=s.seed??s.id??1,o=No(.15,s.duration-e*(t-1)),l=[];for(let f=0;f<t;f++){let p=N=>si(a,f,N),c=ds*f/t+.16*(s.variant||0),d=t>1?2*f/(t-1)-1:0,n=e*(t-1)*ul(s.cadenceMode,f,t,a),h=vl(s,f,t,p),w=ms(...h,s.target),G=s.lob??1,M=f%2?1:-1,v=-3.41,T=2.16,m=1.09,A=.74,S=0,k=0,u=0;switch(s.pattern){case"barrage":v=-4.19+1.49*p(3),T=.49+4.86*p(4),m=.52+2.42*p(5),A=1.46*(p(6)-.28),S=(p(7)-.5)*2;break;case"pincer":T=2.5+M*(1.15+.77*p(3)),m=1.35+.87*d,A=.97*M,S=1.13*M;break;case"cascade":T=5.34-.18*p(3),v=-3.71+3.1*(1+d)*.5,m=1.33+da(c),A=.19,S=.79*d;break;case"serpent":T=2.3+d*.85,m=1.05+ka(c),k=.58,u=1.64,A=.25;break;case"bow":T=1.02+.48*p(3),v=-3.6+p(4),m=.87+.86*da(c),A=3.31+.8*p(6),S=.66*d;break;case"sweep":T=2.75+d*1.83,m=1.83,A=.39,S=1.37*d;break;case"fan":T=2.06+d*.31,A=1.91*d,S=1.25*da(c);break;case"line":T=1.86+d*.32,A=.2;break;case"helix":T=2.55+.58*da(c),m=1.4+.68*ka(c),k=.89,u=1.14;break;case"rain":T=5.95,v=-3.07+1.69*d,m=1.98+.66*ka(c),A=-.47,S=.8*da(c);break;case"swarm":T=2.57+1.81*da(c),m=1.41+1.61*ka(c),A=1.06*ka(c),k=.47,u=.86;break;case"orbit":T=2.7+1.84*da(c),v=-2.48+1.54*ka(c),m=1.68+.72*ka(c),A=.81*da(c),k=.65,u=-.63;break}if(To(s)&&s.pattern!=="barrage"){let N=Math.ceil(t/5),W=Math.floor(f/5),U=Go(5,t-W*5);T=2.67+(f%5-.5*(U-1))*Go(1.09,4.2/No(1,U-1)),v=-3.84+W*Go(.89,2.3/N),m=.43+W*.53}let x=(p(16)-.5)*.81;A+=x,S+=(p(17)-.5)*1.17,s.variant===17&&(k+=.51,u+=M*1.23),s.variant===26&&(A-=.64,S+=M*1.03),To(s)&&(A+=.52*M,S+=1.17*da(c));let b=[v,T,m],F=[v+(w[0]-v)*.31,Qa(T+A*G,.34,6.6),m+S],z=[w[0]-1.62,Qa(w[1]+.41*(T-w[1])+A*.74*G,.13,6.42),w[2]+.86+.25*S],O=n+.699*o,ie=n+.184*o,ae=Na(s)&&ii(l,s,O,...h,!0)>=1;l.push({i:f,delay:n,hit:O,launch:ie,uv:h,p0:b,p1:F,p2:z,end:w,wave:k,spin:u,angle:c,base:o,passes:ae})}return l}var oi=new WeakMap;function Ua(s){let t=[s.id,s.seed,s.count,s.interval,s.duration,s.aim,s.aimX,s.aimY,s.target,s.pattern,s.arrow,s.spread,s.lob,s.cadenceMode,s.variant,s.woundRadius,s.damagePerHit,s.healing].join("|"),e=oi.get(s);if(e?.key===t)return e.paths;let a=gl(s);return oi.set(s,{key:t,paths:a}),a}function ii(s,t,e,a,o,l=!1){let f=0;for(let p of s){let c=e-p.hit;if(p.passes||c<0||l&&c<1e-6)continue;let d=(a-p.uv[0])**2+(o-p.uv[1])**2;f+=(t.damagePerHit??.39)*Math.exp(-1.42*d/(t.woundRadius??.68)**2)*Math.exp(-(t.healing||0)*c)}return f}function Wo(s,t,e,a){return Qa(1-ii(Ua(s),s,t,e,a),0,1)}function ri(s){let t=zo(s.style);return t==="natural"?[.78,.34,-.12]:t==="stylized"?[.36,.79,-.15]:t==="toon"?[.17,.57,.26]:To(s)?[.22,.65,.13]:[.185,1.08,-.265]}var li=new Map;function Wa(s,t){for(let e of s.split(" "))li.set(e,t)}Wa("biome tempest duel tide splash wave ripple fountain waterfall",Bs);Wa("spirit curse breath gesture blade elemental",Ns);Wa("celestia grimoire umbra bolt orb laser portal meteor beam slash projectile quake crack nova implosion",Us);Wa("frontier psyche prism cataclysm rift",Ks);Wa("mythos ritual pyre babylon burst flame sparks smoke dust",ti);var xl={impact:[1,.245],cut:[.49,.18],wave:[.44,.59],quake:[1.03,.53],blast:[1.12,.39],splash:[.58,.33]};Wa("vault",s=>{if(s.loop)return[];if(s.id===2733)return[{at:1.26/5.2,type:"impact",power:.39,span:.171,x:0,y:.87},{at:3.9/5.2,type:"blast",power:.98,span:.36,x:.05,y:-.54}];let t=$o[s.variant];if(!t)return[];let[e,a]=t,[o,l]=xl[a];return[{at:e,type:a,power:o,span:l,x:a==="cut"?.86:0,y:a==="quake"?-1:.32}]});Wa("bastion",s=>["break","impact"].includes(s.shieldMode)&&s.force>0?[{at:.36,type:"impact",power:.76*s.force,span:.27,x:s.impactX??0,y:s.impactY??0}]:[]);Wa("volley",s=>{let t=[],e=Ua(s),a=e.length,o=Uo(s),l=Na(s);for(let f of e){if(f.passes)continue;let p=l&&Wo(s,f.hit,...f.uv)<=0,c=p?"blast":s.element==="Woda"?"splash":s.element==="Ziemia"?"quake":"impact",d=f.end[0]-f.p2[0],n=f.end[1]-f.p2[1],h=Math.hypot(d,n)||1,w=(p?1.26:s.arrow==="bolt"||c==="quake"?.88:.59)/Math.sqrt(1+a*.18);t.push({at:f.hit/s.duration,type:c,power:w,span:p?.31:Math.min(.2,.099+1.1*(s.interval||0)),x:o?d/h:.75,y:o?n/h:s.pattern==="rain"?-.97:0,index:f.i,point:o?f.end:void 0,breach:p})}return t});var ni=new WeakMap,us=Object.freeze([]);function Eo(s){if(!s||s.main===!1||s.shieldMode==="still")return us;let t=ni.get(s);if(t)return t;let e;Array.isArray(s.contacts)?e=s.contacts.map(o=>o.type==="wave"&&s.cine?{...o,shock:!0}:o):Number.isFinite(s.impactAt)?e=[{at:s.impactAt,type:"impact",span:.25,power:1}]:e=li.get(s.kind)?.(s)||us;let a=e.length?e.filter(o=>Number.isFinite(o.at)&&o.at>=0&&o.at<1&&o.power>0).map(o=>({...o,x:o.x||0,y:o.y||0,span:o.span||.25})).sort((o,l)=>o.at-l.at):us;return ni.set(s,a),a}var vs=new Map;function ao(s,t){for(let e of s.split(" "))vs.set(e,t)}ao("aura heal vines crystals runes empower vault biome celestia grimoire ritual",0);ao("dust ripple wave splash fountain waterfall burst quake crack cataclysm tide frontier",1);ao("trail slash blade spirit gesture breath duel",2);ao("orb implosion nova portal rift elemental curse psyche fracture",3);ao("bolt beam laser wall vortex flame plumes smoke pyre umbra tempest",4);ao("shards sparks web mythos prism babylon conflux",5);ao("wind",6);function yl(s){return!s.mod&&s.main!==!1&&s.shieldMode!=="still"&&vs.has(s.kind)}var to;function bl(){if(!to){to=new Uint8Array(16384*2);let e=381047;for(let a=0;a<to.length;a+=2)e=Math.imul(e,1664525)+1013904223|0,to[a]=e>>>24;for(let a=0;a<128;a++)for(let o=0;o<128;o++)to[2*(o+128*a)+1]=to[2*((o+23&127)+128*(a+13&127))]}let t=new it.DataTexture(to,128,128,it.RGFormat);return t.magFilter=t.minFilter=it.LinearFilter,t.wrapS=t.wrapT=it.RepeatWrapping,t.needsUpdate=!0,t}var Oo=`
  uniform float seconds,gain,depthScale,curl,profile,spread,extent,pitch,seed,drift;
  uniform vec3 rise;
  uniform vec3 ink,hue,fire;
  uniform vec2 air,thrust;
  uniform vec2 reaction;
  varying vec4 source;
  uniform sampler2D lattice;
  float noise3(vec3 p){
    vec3 g=floor(p),w=fract(p);
    w=w*w*(3.-2.*w);
    vec2 uv0=(g.xy+w.xy+g.z*vec2(23.,13.)+.5)/128.;
    vec2 k=texture2D(lattice,uv0).rg;
    return mix(k.r,k.g,w.z);
  }
`,ci=`
  attribute vec4 strand;
  const float tau=6.28318530718;
  // r controls radius. s is a position on a continuous path, never a
  // sprite's screen coordinate. Each pass samples the same field.
  vec3 advect(float s){
    float a=strand.x*tau+seed;
    float k=strand.y,d=strand.z;
    float sweep=seconds*drift;
    float side=strand.w>.5?1.:-1.;
    float twist=sin(a+s*4.67+sweep*1.72)*curl;
    float launch=reaction.x;
    float r=spread*(.43+.64*d);
    float y=(s-.5)*extent;
    vec3 p;
    if(profile<.5){
      // Shafts in a shallow conical fan, with two independently revolving
      // layers in front of and behind the emitter.
      a+=sweep*.47+(.3+.59*pitch)*s+.178*twist;
      r*=.38+1.08*s+.09*twist;
      p=vec3(r*cos(a),.18+extent*s*(.58+.47*k),r*sin(a));
    }else if(profile<1.5){
      a+=sweep*.56+s*(1.12+.55*k)+.1*twist;
      r*=.71+.36*k+.48*launch;
      p=vec3(cos(a)*r,.2+extent*(.16+.63*k)+.14*twist,r*sin(a));
    }else if(profile<2.5){
      // Inclined arcs are aligned with the last real cut.
      float angle=(s-.5)*1.32+a+sweep*.94;
      float tilt=pitch+.21*twist+thrust.y*.49;
      float edge=r*(.86+.25*launch);
      vec2 plane=vec2(edge*cos(angle),.54*edge*sin(angle)+.48*side);
      p=vec3(plane.x*cos(tilt)-plane.y*sin(tilt),extent+dot(plane,vec2(sin(tilt),cos(tilt))),
        edge*.86*sin(angle)+.73*side);
    }else if(profile<3.5){
      a+=sweep*side+(s-.5)*2.21;
      r*=.78+.23*cos(2.*a+sweep)+.16*twist+.24*launch;
      float tilt=pitch+.87*side;
      p=vec3(r*cos(a),extent+r*sin(a)*cos(tilt),r*sin(a)*sin(tilt)+side*.38);
    }else if(profile<4.5){
      a+=s*1.76+sweep+.23*twist;
      r*=(.62+.69*s)*(1.+launch*.36);
      p=vec3(r*cos(a),rise.x+extent*s*(.63+.59*k),r*sin(a));
      p.xz+=s*s*rise.y*air;
      p.x+=s*rise.z;
    }else if(profile>5.5){
      vec2 dir=length(air)>.06?normalize(air):vec2(1.,0.);
      float phi=a+s*8.6-sweep;
      vec2 xz=mat2(dir.x,dir.y,-dir.y,dir.x)*vec2((s-.5)*8.9,cos(phi)*r*.69);
      p=vec3(xz.x,2.4+.62*r*sin(phi)+.23*twist,xz.y);
    }else{
      float yaw=a+sweep*.41;
      float ray=r*(.1+1.32*s+.29*launch);
      p=vec3(cos(yaw)*ray,extent+sin(yaw)*ray*.79+twist*.18,(k-.5)*(1.+3.81*s));
    }
    p.xz+=air*min(1.13,s*s)*.061;
    p.z*=depthScale;
    p.xy+=thrust*launch*.43;
    p.y=max(.048,p.y);
    return p;
  }
`,wl=Oo+ci+`
  varying vec3 eye,entry;
  varying vec4 horizon;
  void main(){
    float u=.33+.36*strand.y+.13*sin(seconds*.93+strand.x*tau);
    vec3 center=advect(u);
    vec3 delta=advect(u+.085)-advect(u-.085);
    vec3 axis=normalize(delta+vec3(.00001,.00001,.0));
    vec3 wing=normalize(cross(axis,abs(axis.z)>.94?vec3(0.,1.,0.):vec3(0.,0.,1.)));
    vec3 back=cross(wing,axis);
    float width=(.286+.52*strand.z)*(.68+.106*spread);
    if(profile>3.5&&profile<4.5)width*=min(.78,.28+.36*spread);
    float span=clamp(length(delta)*1.84,.49,2.52);
    if(profile>.5&&profile<1.5)span*=1.34;
    vec3 radius=vec3(width,span,width*(.49+.51*depthScale));
    mat3 basis=mat3(wing,axis,back);
    vec3 viewer=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
    eye=transpose(basis)*(viewer-center)/radius;
    entry=position;
    vec3 surface=center+basis*(radius*entry);
    horizon=vec4(vec3(wing.y,axis.y,back.y)*radius,center.y);
    source=vec4(strand.x,strand.y,center.z,strand.w);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(surface,1.);
  }`,kl=Oo+`
  varying vec3 eye,entry;
  varying vec4 horizon;
  void main(){
    vec3 ray=normalize(entry-eye);
    // entry is close to the origin and maintains precision for distant cameras.
    vec3 middle=entry-ray*dot(ray,entry);
    float d2=dot(middle,middle);
    if(d2>=1.)discard;
    float halfChord=sqrt(1.-d2);
    float height=dot(horizon.xyz,middle)+horizon.w;
    float ground=smoothstep(-.04,.24,height);
    vec3 p=middle*vec3(1.55,2.29,1.55)+vec3(5.*source.y,-seconds*.56,51.*source.x+seconds*.18);
    float k=noise3(p);
    float haze=noise3(p+ray*.68*halfChord);
    float eddy=noise3(p*2.39+vec3(k,0.,haze)*curl);
    float field=.31*k+.32*haze+.37*eddy;
    float slope=.68+.61*(k-haze);
    float fog=smoothstep(.15,.83,field)*halfChord*(1.-d2);
    float edge=exp(-abs(field-.55)*26.)*halfChord*(1.-d2);
    float shade=clamp(.24+slope*.48+.26*source.w,0.,1.);
    vec3 paint=mix(ink,hue,.34+.43*shade);
    vec3 light=mix(paint,fire,.1+.17*shade);
    float nearSide=smoothstep(-.5,2.,source.z);
    float alpha=(.176*fog+.055*edge)*ground*gain*(1.-.39*nearSide);
    vec3 c=light*(.57+.63*slope)+hue*reaction.y*.27;
    gl_FragColor=vec4(c,clamp(alpha,0.,.39));
    #include <colorspace_fragment>
  }`,zl=Oo+ci+`
  varying vec2 st;
  void main(){
    st=vec2(uv.x,uv.y*2.-1.);
    vec3 point=advect(uv.x);
    vec3 tangent=advect(uv.x+.012)-advect(uv.x-.012);
    vec4 projected=modelViewMatrix*vec4(point,1.);
    vec2 axis=(modelViewMatrix*vec4(tangent,.0)).xy;
    vec2 side=vec2(-axis.y,axis.x)/max(.0001,length(axis));
    float size=.14+.26*strand.z+.17*reaction.x;
    projected.xy+=st.y*side*size*length(modelViewMatrix[0].xyz);
    source=vec4(strand.x,strand.y,point.z,smoothstep(.02,.24,point.y));
    gl_Position=projectionMatrix*projected;
  }`,Ml=Oo+`
  varying vec2 st;
  void main(){
    float u=st.x;
    float wave=sin(u*3.141592);
    float textureFlow=noise3(vec3(6.*u-seconds*drift*2.,16.*source.x,source.y*8.+seconds*.41));
    float dist=abs(st.y+.39*(textureFlow-.5)*curl);
    float edge=max(.024,.62*fwidth(dist));
    float contour=(1.-smoothstep(.0,.046+edge,dist))*min(1.,.049/edge);
    float glow=exp(-dist*5.7);
    float thread=contour*textureFlow+glow*.23;
    float flare=smoothstep(.19,.81,textureFlow);
    float tap=source.w*gain*wave*wave*(.31+.69*flare)*(1.-smoothstep(.63,1.,abs(st.y)));
    float alpha=tap*thread*(.31+.32*reaction.y);
    gl_FragColor=vec4(mix(hue,fire,.48*contour+.15),min(.68,alpha));
    #include <colorspace_fragment>
  }`;function fi(s,t){if(!yl(t)||t.volume===0)return null;let e=Math.min(3,Math.max(t.quality==="eco"?2:0,t.lod|0)),a=vs.get(t.kind),o=N=>({value:N}),f=(t.seed??t.id??0)>>>0,p=()=>((f=Math.imul(f,1664525)+1013904223>>>0)>>>0)/4294967296,c=p(),d=p()>.5?1:-1,[n,h,w]=t.colors.map(N=>o(new it.Color(N))),G=t.scaleTag==="small"?.71:t.scaleTag==="epic"?1.09:1,M=([2.24,2.87,2.48,2.63,1.42,3.21,2.31][a]+.51*(c-.5))*G,v=[5.33,.81,2.27,2.53,4.61,2.36,2.4][a],T=new it.Vector3(.09,0,0),m=t.kind==="plumes"?Math.floor(t.variant/8):-1;m>=0&&(T.set(m===0?1.08:m===3?.73:.24,m===3?.1:.67,m===3?-3.47:0),M=m===0||m===3?.47:m===4?.23:.77,v=m===3?3.46:4.62),(t.kind==="flame"||t.kind==="smoke")&&(M=t.id===205?.18:.61*G,v=t.id===205?3.84:4.64,T.y=t.kind==="smoke"?.43:.22),(t.kind==="umbra"||t.kind==="pyre")&&(M*=1.28);let A={seconds:o(0),rise:o(T),gain:o(1),depthScale:o(t.parallax??1),curl:o(t.turbulence??1),profile:o(a),spread:o(M),extent:o(v),pitch:o(d*(.27+.79*c)),seed:o(c*6.283),drift:o(d*(.43+.44*p())),ink:n,hue:h,fire:w,lattice:o(bl()),reaction:o(new it.Vector2),air:o(new it.Vector2),thrust:o(new it.Vector2)},S=[],k=[11,8,6,4][e],u=Float32Array.from({length:k*4},p);for(let N=0;N<k;N++)u[4*N]=(N+.38*u[4*N])/k;function x(N,W,U,E,oe=!1){let X=new it.InstancedBufferGeometry().copy(N);X.setAttribute("strand",new it.InstancedBufferAttribute(u,4)),X.instanceCount=k;let R=new it.ShaderMaterial({uniforms:A,transparent:!0,depthWrite:!1,forceSinglePass:!0,side:oe?it.DoubleSide:it.FrontSide,blending:it.AdditiveBlending,vertexShader:W,fragmentShader:U}),Z=new it.Mesh(X,R);Z.name=E,Z.renderOrder=oe?7:1,Z.frustumCulled=!1,s.add(Z),S.push(Z)}x(new it.BoxGeometry(2,2,2),wl,kl,"Refracted air"),e<2&&!["plumes","dust","waterfall","smoke","flame","burst","splash"].includes(t.kind)&&x(new it.PlaneGeometry(1,1,e===0?37:24,1),zl,Ml,"Glancing rays",!0);let b=Eo(t),F=["smoke","flame","wind","dust","plumes","sparks"].includes(t.kind),z=t.kind==="vault"?.48:F?t.id===205?.18:.52:["curse","umbra","rift","psyche","elemental","pyre"].includes(t.kind)?1.39:1,O=(t.volume??1)*z*(t.style==="natural"?.66:t.style==="toon"?.63:t.look==="ink"?1.13:1),ie=t.duration||3,ae=it.MathUtils.smoothstep;return(N,W=0,U=0)=>{let E=t.loop?N/ie%1:Math.min(1,N/ie),oe=t.loop?1:ae(E,.024,.22)*(1-ae(E,.72,.993)),X=0,R=0,Z=0,D=0;for(let _ of b){let B=(E-_.at)*ie;if(B<0||B>1.3)continue;let i=Math.exp(-2.87*B)*_.power;X+=i*8.6*B,R+=i,Z+=i*(_.x||0),D+=i*(_.y||0)}A.seconds.value=t.loop&&t.kind==="vault"?1.31*Math.sin(E*Math.PI*2):N,A.reaction.value.set(Math.min(1,X),Math.min(1,R)),A.thrust.value.set(Z,D),A.air.value.set(W,U),A.gain.value=oe*O*(1+.47*Math.min(1,R));for(let _ of S)_.visible=A.gain.value>.003}}import*as Gt from"three";var Tl=new Set([1,2,3,7,12,17,27,34,36,47,50]),ql={vault:[.39,.4,2.4,4.6,.79],spirit:[.79,-.41,1.81,5.75,.71],biome:[.38,.86,2.64,4.4,.95],frontier:[.41,-.49,2.61,2.4,1.3],celestia:[.72,.35,3.62,5.8,.77],mythos:[.52,.62,2.62,5.3,.77],gesture:[.36,-.65,2.45,3.85,1.04],grimoire:[.67,-.29,2.41,4.4,.7],curse:[-.23,-1.08,2.31,5.18,1.07],pyre:[1.49,.72,2.54,5.4,1.33],prism:[.69,.75,2.86,5.11,1.2],breath:[.48,.68,2.61,3.79,.92],tempest:[-.86,-.52,2.45,4.6,.72],psyche:[-.41,.86,2.46,4.13,1.2],umbra:[1.07,-.63,2.59,4.41,1],ritual:[.94,.83,2.61,6.1,.96],duel:[.83,-.56,2.62,4.1,.82],babylon:[-.52,.46,3.45,5.9,.95],dust:[.18,.34,1.35,1.35,.61]};function Al(s){let t=s|0;return()=>((t=Math.imul(t,1664525)+1013904223>>>0)>>>0)/4294967296}var pi=`
  uniform vec3 lowTint,tint,hot;
  uniform float seconds,phase,swirl,age,strike,weight,style,soil;
  uniform vec2 breeze,thrust;
  uniform vec4 flow;
  varying vec2 plane;
  varying vec4 power;
`,Sl=pi+`
  attribute vec4 pick;
  vec3 advect(float t){
    float a=pick.x*6.28318,b=pick.y,c=pick.z,h=pick.w;
    float time=t*flow.x;
    float theta=a+flow.y*t*(.46+c)+.26*swirl*sin(2.4*b+1.24*t+c*5.2);
    float v=fract(b+time*(.14+.089*h));
    float rad=flow.z*(.25+.95*c+.12*swirl*sin(6.28318*v+time+a));
    float height=.08+flow.w*v;
    float offset=age+t-seconds;
    float kick=1.-exp(-max(0.,offset)*(1.61+2.*h));
    float push=kick*weight;
    if(soil>.5){
      float delay=b*.15;
      float life=clamp(phase*1.52-delay,0.,1.);
      float range=pow(life,.76)*(.5+2.35*pick.z);
      rad=range*(1.+.39*cos(a*3.+1.7));
      theta=a+.15*t;
      height=.09+(1.-life)*life*5.5*b*(.27+c);
    }else{
      float spin=smoothstep(.15,.43,phase)*(1.-smoothstep(.42,.88,phase));
      rad*=1.-.33*swirl*spin*(1.-c)+.32*push;
      height+=1.2*push*(.3+h)*sin(a+b*4.);
    }
    vec2 xz=vec2(cos(theta),sin(theta))*rad;
    xz+=.12*breeze*(v-.31);
    xz.y+=soil>.5?0.:1.71*(h-.33);
    vec3 loc=vec3(xz.x,height,xz.y);
    loc.xy+=thrust*push*1.09;
    return loc;
  }
  void main(){
    vec3 p=advect(seconds);
    vec4 local=modelViewMatrix*vec4(p,1.);
    vec2 dv=(modelViewMatrix*vec4(p-advect(seconds-.018),0.)).xy;
    float speed=length(dv);
    vec2 d=normalize(dv+vec2(.0001));
    float blur=smoothstep(.64,3.84,abs(p.z));
    float scale=.014+.023*pick.w+.102*blur+.012*strike;
    if(soil>.5)scale*=.87;
    vec2 size=vec2(scale+min(.098,speed*.86),scale);
    local.xy+=mat2(d.x,d.y,-d.y,d.x)*(position.xy*size);
    gl_Position=projectionMatrix*local;
    float v=fract(pick.y+seconds*flow.x*(.14+.089*pick.w));
    float fade=smoothstep(0.,.18,v)*(1.-smoothstep(.74,1.,v));
    float pulse=.14+.72*pow(.5+.5*cos(seconds*4.+pick.z*25.),3.);
    if(soil>.5){
      float life=phase*1.52-.15*pick.y;
      fade=smoothstep(.0,.11,life)*(1.-smoothstep(.59,.98,life));
      pulse=.38+.49*pick.w;
    }
    plane=position.xy;
    power=vec4((pulse+.55*strike)*fade*smoothstep(.04,.18,p.y),blur,pick.z,pick.w);
  }`,Pl=pi+`
  void main(){
    vec2 q=plane;
    float r=length(q);
    float aa=min(.42,.54*fwidth(r));
    float spot=1.-smoothstep(.075,.29+aa,r);
    float lens=exp(-4.*r*r)*.16+.054*exp(-abs(r-.58)*12.);
    float shape=mix(spot+.16*exp(-6.*r*r),lens,power.y);
    float glint=exp(-14.*abs(q.x*q.y)-r*2.)*smoothstep(.82,.98,power.w);
    vec3 c=mix(tint,hot,power.z*.88)*(1.+strike*.37);
    c=mix(c,lowTint,.47*power.y);
    float alpha=(shape+.41*glint)*power.x*style;
    gl_FragColor=vec4(c*1.27,min(1.,alpha));
    #include <colorspace_fragment>
  }`;function di(s,t){let e=ql[t.kind],a=t.kind==="dust";if(t.kind==="vault"&&t.loop||t.mod||!e||t.lod>1||t.quality==="eco"||a&&!Tl.has(t.id)||t.shieldMode==="still")return;let o=Al(t.seed??t.id),l=Eo(t),f=l.filter(v=>["blast","quake","splash"].includes(v.type)&&v.power>.3).map(v=>({point:v.point||[0,v.type==="blast"?1.68:.14,0],at:v.at,power:v.power*.86,ground:v.type!=="blast"})),p=f.length&&t.lod===0&&!a?co(s,t,f,ga(o)):null,c=Math.max(16,Math.round((t.density??1)*(a?560:498)*(t.style==="natural"?.76:1))),d=new Gt.InstancedBufferGeometry().copy(new Gt.PlaneGeometry(2,2));d.setAttribute("pick",new Gt.InstancedBufferAttribute(Float32Array.from({length:c*4},o),4)),d.instanceCount=c;let n=v=>({value:v}),h=t.colors.map(v=>n(new Gt.Color(v))),w={seconds:n(0),phase:n(0),age:n(-1),strike:n(0),weight:n(0),swirl:n(t.turbulence??1),lowTint:h[0],tint:h[1],hot:h[2],thrust:n(new Gt.Vector2),breeze:n(new Gt.Vector2),style:n(t.style==="natural"?.69:1),flow:n(new Gt.Vector4(...e)),soil:n(+a)},G=new Gt.Mesh(d,new Gt.ShaderMaterial({uniforms:w,transparent:!0,blending:Gt.AdditiveBlending,depthWrite:!1,vertexShader:Sl,fragmentShader:Pl}));G.renderOrder=8,G.name="Drift \xB7 secondary transport",G.frustumCulled=!1,s.add(G);let M=Gt.MathUtils.smoothstep;return(v,T,m)=>{let A=v/t.duration;w.breeze.value.set(T,m),w.phase.value=t.loop?.31:A,w.seconds.value=v,w.style.value=(t.style==="natural"?.68:1)*(t.loop?1:M(A,0,.135)*(1-M(A,.78,1)));let S,k=0;for(let u of l)u.at<=A&&(S=u);S&&(k=(A-S.at)*t.duration),w.age.value=S?k:-1,w.strike.value=S?S.power*Math.exp(-k*4.3):0,w.weight.value=S?e[4]*S.power:0,w.thrust.value.set(S?.x??0,S?.y??0),p?.(A,T,m)}}import*as He from"three";var hi=`
  vec3 breaker(float u,float v,float arm,float layer){
    float h=v*2.-1.,a=u*TAU,side=arm-1.;
    float k=stage.x,open=stage.y,after=stage.z,fall=stage.w;
    float rot=orbit.x,hand=orbit.y,size=orbit.z,warp=orbit.w;
    float s=sin(beat+seed+arm*2.7),arc=sin(PI*u);
    float chop=sin(17.*u+beat+seed)+.5*sin(39.*u-beat*1.7+arm)+.26*sin(84.*u+beat*3.);
    float lip=(.08+.14*v)*chop*chaos;
    float jagged=lip+.14*layer+.044*sin(7.*h+beat);
    vec3 p=vec3(0.);
    if(mode==6.){
      // A sloping sink with a ragged lip and an inverted central jet.
      float angle=a+side*2.09+3.*v+beat*.51;
      float radius=(.28+3.46*v)*(1.-.84*k)+.47*abs(side)*v;
      radius+=after*(.26+v*v*1.64);
      float y=.17+v*v*(1.46+lip+.43*side)*open+after*4.85*(1.-v);
      vec2 q=dir(angle)*(radius+jagged*.51);
      p=vec3(q.x,y,q.y);
    }else if(mode==7.){
      float curl=v*(1.47+2.56*k)+.19*chop;
      float height=arc*(.55+1.86*open+.49*side);
      p=vec3(-3.71+k*5.49+side*.83-height*sin(curl)+lip,
        .11+height*(1.-cos(curl))+lip,(u-.5)*7.35+.64*s+v*side*.44);
      p.x+=1.36*fall;p.y*=1.-fall;
    }else if(mode==8.){
      float angle=a+beat+1.8*v;
      float radius=.28+.73*v*v+.23*lip;
      float rise=after*(4.16+side*.59+chop*.45);
      p=vec3(side*1.69+cos(angle)*radius+.74*side*v*after,
         .09+v*(.38*k+rise)+lip,side*.62+sin(angle)*radius+v*v*1.18*after);
    }else if(mode==9.){
      float cut=side==0.?1.:side;
      float r=(u-.5)*8.;
      p=vec3(r,.26+(3.12+h*.83+lip)*arc+cut*.71*r*.44+side*.45,
          cut*(3.74*(1.-k)-1.81*fall)+r*.45*cut+v*.49+arc*s*.36);
      p.y*=1.-fall;
    }else if(mode==10.){
      float theta=u*(8.1+warp*2.67)+beat*.62+side*.38;
      float radius=(.16+u*2.46+.47*h+.26*side+lip)*open;
      p=vec3(radius*cos(theta),2.73+radius*sin(theta),3.7*(u-.5)+h*.47+.4*side);
      p.y*=1.-.96*fall;p.x+=1.13*fall*side;
    }else if(mode==11.){
      float x=(u-.5)*7.8;
      float line=sin(32.*u+arm)+.32*sin(59.*u+seed);
      p=vec3(x+.47*h+.24*chop,.28+v*(4.53+.66*line)+1.78*(1.-k),
         1.53*side+.6*sin(8.*u+beat+arm)+.22*h);
      p.y*=1.-fall;
    }else if(mode==12.){
      float span=2.*u-1.,wing=abs(span);
      float flap=cos(beat*1.21+arm*.44);
      p=vec3(span*(4.17-.89*h*h),.37+3.1*open+wing*wing*flap*1.68+
        .82*arc*sin(v*PI)+lip+.24*side,(v-.5)*3.11+2.46*wing*wing+side*.51+3.1*k-2.67);
      p.y*=1.-fall;
    }else{
      float local=phase-(.38+.17*arm);
      float splash=bell(sat((local+.24)/.42));
      float angle=a*(.79+.08*warp)+side*1.2+beat*.43+v*1.67;
      float radius=.12+v*1.55+lip;
      p=vec3(side*2.43+radius*cos(angle)+splash*v,
        .12+v*splash*(4.28+chop*.46)+lip,side*.82+radius*sin(angle));
    }
    p.y=max(.034,p.y*size+jagged*.37);
    p.x*=hand;
    p.xz=mat2(dir(rot),dir(rot+PI*.5))*p.xz;
    p.xz+=breeze*sq(p.y)*.002+chaos*(noiseAt(p.xz*1.52+vec2(p.y,beat))-.5)*(.13+.11*v);
    return p;
  }
`;function mi(s,t,e,a,o){let l=e/t.duration,{launch:f,hit:p,wave:c}=t.cine,d=k=>Math.min(1,Math.max(0,k)),n=(k,u)=>{let x=d((l-k)/(u-k));return x*x*(3-2*x)},h=(l-p)*t.duration,w=(l-c)*t.duration,G=k=>{let u=Math.sin((t.seed??t.id)*.712+k*17.12)*8912.32;return u-Math.floor(u)},M=n(p,p+.075)*(1-n(c+.045,.97)),v=(t.variant===7?.64:0)+(G(1)-.5)*1.32;s.orbit.value.set(v,G(2)<.5?-1:1,.82+.31*G(3),G(4)),s.seconds.value=e,s.phase.value=l,s.beat.value=e*(1.08+G(5)*.81),s.stage.value.set(n(f,p),n(0,f+.14),M,n(p-.047,c+.091)),s.surge.value.set(h,w,0,0),s.breeze.value.set(a,o),s.lumens.value=(h<0?0:.89*Math.exp(-h*8))+(w<0?0:.76*Math.exp(-w*5)),s.wet.value=n(0,.044)*(1-n(.79,1));let T=[6,8,13].includes(t.variant),m=n(0,.09)*(1-n(T?c+.08:p,T?.98:c+.116)),A=h<0?0:1-n(p+.057,p+1.13/t.duration),S=w<0?0:1-n(c+.115,1);return[0,m,0,A,S,S]}var gs=`
  vec3 swimPath(float t,float side){
    float cycle=TAU*t/10.4;
    float climb=smoothstep(1.13,3.54,t+.18*side);
    float flight=climb*fade(3.64,5.36,t+.18*side);
    float coil=smoothstep(3.71,6.53,t)*fade(7.08,8.63,t);
    float dive=smoothstep(6.51,7.32,t)*fade(7.67,8.64,t);
    float turn=3.*cycle+.36*sin(2.*cycle+.39)+.18*side*sin(3.*cycle+seed);
    float a=orbit.x-.34+orbit.y*turn+(side<0.?PI:0.);
    float r=2.84+.32*cos(3.*cycle+side)+.17*side*sin(2.*cycle+seed);
    r=mix(r,1.58+.14*sin(2.*a),coil);
    r*=orbit.w*(1.-.24*flight)*(1.-.87*dive);
    float bank=.78*side*cos(3.*cycle+.42)+.47*sin(2.*a+seed);
    float y=.61+.17*sin(a*2.+side)+3.36*flight*orbit.z+2.01*coil;
    y+=bank*(.76*flight+coil);
    vec2 q=dir(a)*r;
    return vec3(q.x,y*(1.-.96*dive),q.y);
  }
`,ui=gs+`
  vec3 tide(float family,float u,float v,float layer,float arm){
    float side=arm<.5?-1.:1.;
    float roll=beat+seed+arm*2.7;
    float h=v*2.-1.,endWeight=sqrt(bell(u));
    float foam=sin(21.*u-roll*3.)+.46*sin(47.*u+roll*4.)+.28*cos(113.*u-roll*9.);
    float w=(.87+.081*foam+.087*layer)*endWeight;
    vec3 p=vec3(0.);
    if(family==0.){
      // A low trailing edge stays in the pool while the lip banks overhead.
      float wake=1.-u;
      float age=.11+wake*(1.57+.54*stage.z+.26*stage.w);
      p=swimPath(seconds-age,side);
      vec2 radial=p.xz/max(.01,length(p.xz));
      float ribbon=(1.-.45*stage.w)*w;
      float bank=.31+.76*sin(beat-3.1*wake+side)+.8*stage.z+.64*h;
      float fold=h*cos(bank)+.27*sin(PI*v)+.19*layer;
      p.xz+=radial*(ribbon*fold+.21*wake);
      p.y=mix(.16,p.y,smoothstep(.0,.48,u));
      p.y+=ribbon*(.87*h*sin(bank)+.17*foam+.23*layer-.19*wake);
      // Pull the hanging tail into the same cavity that receives the head.
      float sinkIn=smoothstep(6.69,7.49,seconds-.18*wake)*fade(7.81,9.49,seconds);
      p.xz*=1.-.82*sinkIn;
      p.y*=1.-.96*sinkIn;
    }else if(family==1.){
      // A recessed continuous bed and three shearing lips share the rotation.
      float turn=orbit.x+orbit.y*beat;
      float drawIn=stage.z*.18+stage.w*.37;
      float recoil=bell(sat(surge.y/1.94));
      float reach=orbit.w*(.94-drawIn+.11*recoil);
      if(arm>2.5){
        float a=u*TAU;
        float z=orbit.y*(a-turn)+5.6*v;
        float crest=.5+.5*sin(z*3.+.24*sin(5.*z+beat));
        float r=4.57*v;
        float y=.14+(.32+.26*crest+.19*recoil)*smoothstep(.0,.23,v)*fade(.37,1.,v);
        vec2 q=dir(a)*r*reach;
        p=vec3(q.x,y,q.y);
      }else{
        float a=turn+arm*TAU/3.-orbit.y*(5.6*u+.43*v+.044*foam);
        float r=.29+4.17*u+w*(.34*h+foam*.071-.19*sin(PI*v));
        float y=.14+w*(.26+.54*v+.14*foam+.33*recoil);
        y+=w*(.18*cos(2.*a+beat)+stage.z*v*.39);
        vec2 q=dir(a)*r*reach;
        p=vec3(q.x,y,q.y);
      }
    }else{
      // Condense from the eye of the whirlpool, fall, then flatten outwards.
      float a=TAU*u,theta=(v-.5)*PI;
      float l=cos(theta),y=sin(theta);
      float bend=sin(3.*a+theta*5.+beat*3.)+.46*cos(7.*a-theta*8.-beat*4.);
      float fall=surge.z,form=surge.w,squash=smoothstep(-.012,.17,surge.x);
      float r=(1.15+.094*bend+.09*noiseAt(dir(a)*2.+v*9.+beat).r)*l;
      vec2 q=dir(a)*r*form*(1.-.26*fall+1.69*squash);
      float centre=mix(.55,2.58,form)-1.12*fall;
      float height=centre+y*(1.04+.35*fall)*form;
      p=vec3(q.x,mix(height,.21+.16*y,squash),q.y);
      p.x+=.23*y*sin(beat+v*3.)*form*(1.-fall);
    }
    p+=chaos*vec3(.11,.18,.14)*(haze(p.xz*1.74+p.y+dir(beat)*1.6)-.5);
    return p;
  }
`;var vi=`
  uniform vec3 deep,sea,white;
  uniform vec2 breeze;
  uniform vec4 orbit,stage,surge;
  uniform float seconds,phase,beat,look,detail,mode,seed,chaos,wet,lumens,sink;
  uniform sampler2D grain;
  const float TAU=6.28318530718;
  const float PI=3.14159265359;
  float sat(float x){return clamp(x,0.,1.);}
  float sq(float x){return x*x;}
  float bell(float x){return sat(4.*x*(1.-x));}
  float fade(float a,float b,float x){return 1.-smoothstep(a,b,x);}
  vec2 dir(float a){return vec2(cos(a),sin(a));}
  vec3 unit(vec3 v){return v*inversesqrt(max(1.e-14,dot(v,v)));}
  vec2 noiseAt(vec2 p){return texture2D(grain,(p+.5)/128.).rg;}
  float haze(vec2 p){
    mat2 w=mat2(1.59,1.3,-1.3,1.59);
    return dot(noiseAt(p),vec2(.55,.08))+.26*noiseAt(w*p).x+.11*noiseAt(w*w*p).x;
  }
  vec3 grade(vec3 col){
    if(look==1.)return col*.83;
    if(look==2.)return col*1.04+sea*.08;
    if(look==3.)return .21*floor(4.76*col+.49);
    return col;
  }
`,qo=`
  ${hi}
  ${ui}
  // 0 sweep / 1 spiral / 2 tear / 3 primary crown / 4 secondary jets.
  // PARAM: along the stream, transversely across it, layer and arm number.
  vec3 currentAt(float family,float u,float v,float layer,float arm){
    float h=v*2.-1.,endWeight=sqrt(bell(u));
    float flow=u*TAU-beat;
    float fold=sin(u*3.*TAU-4.*beat+seed+arm)+.47*sin(6.*TAU*u-6.*beat+2.7*h);
    float wave=.085*fold+.055*sin(7.*TAU*u-beat*7.+h);
    float wobble=sin(u*8.6+beat*2.+arm*2.15);
    float trace=layer*endWeight;
    vec3 p=vec3(0.);
    if(mode==0.&&family<3.)p=tide(family,u,v,layer,arm);
    else if(mode>=6.&&family==1.)p=breaker(u,v,arm,layer);
    else if(family==0.){
      // A stream can bank around either axis. Rotating the cross section
      // exposes the transparent body between the thicker rolls of foam.
      float a=orbit.x+(u-.5)*orbit.w+.036*fold+.055*trace;
      float bank=1.07*cos(a*1.34+.67*sin(beat)+.34*sin(u*13.+beat));
      float wide=(.75+.104*fold+.171*wobble)*endWeight;
      float lateral=h*wide+.30*trace*sin(2.*flow+layer);
      float radial=2.73+.12*wobble+.091*fold;
      float z=sin(bank)*lateral+.16*trace+wave*h+.23*sin(a*2.1+beat);
      radial+=lateral*cos(bank)+.17*trace*sin(3.*flow);
      if(mode==4.){
        // A three-lobed knot, with alternating near and far crossings.
        a=TAU*u+beat+trace*.066;
        vec2 loop=.99*vec2(sin(a)+2.*sin(2.*a),cos(a)-2.*cos(2.*a));
        vec2 outwards=dir(.5*PI-2.*a);
        loop+=outwards*(lateral*.84+wave);
        p=vec3(loop.x,2.52+1.53*sin(3.*a)+z*.74,loop.y*1.13);
      }else{
        vec2 q=vec2(radial+wave*h,radial)*dir(a);
        float st=sin(orbit.y),ct=cos(orbit.y);
        p=vec3(q.x,orbit.z+q.y*st-z*ct,q.y*ct+z*st);
      }
    }else if(family==1.&&arm>2.5){
      // A recessed continuous bed connects the three sheets in a sink.
      // Drive its travelling pressure lobes from the same signed rotation.
      float a=TAU*u;
      float spin=a+(sink==1.?-beat:beat)+2.12*v;
      float wall=(sink==1.?1.42:2.33)*(1.-exp(-v*4.8));
      float rip=.13*sin(3.*spin)+.073*cos(7.*spin)+.035*sin(14.*spin);
      float y=.11+wall*(.73+rip)-.51*v*v;
      float r=v*(sink==1.?4.14:3.13)*(1.+rip*.28);
      vec2 q=dir(a)*r;
      p=vec3(q.x,y,q.y);
    }else if(family==1.){
      float a=TAU*arm/3.+beat-5.8*u+.079*fold+.18*h+.1*trace;
      if(sink==1.)a+=1.92*(1.-u)+.14*sin(23.*u+beat);
      if(sink==2.)a=-a-1.79*(1.-u)+.53*cos(beat);
      float R=stage.z;
      float curl=sin(PI*v);
      float r=(.18+u*3.94+endWeight*(.14*h+.15*fold-.21*curl)+trace*.19)*R;
      float lift=stage.w*endWeight*(1.13+.28*fold+.24*wobble);
      r+=stage.w*(.14+wave)*v;
      vec2 q=dir(a)*r;
      float y=.105+v*lift+.06*wave+trace*.22+.15*wobble+.16*curl;
      y+=.22*(1.-u)+2.42*(1.-R)*(1.-u)+stage.w*.38*u;
      if(sink==1.){
        float bowl=1.-exp(-u*5.);
        y=y*(.26+.38*bowl)+.89*bowl-.31*u;
        q*=.83+.054*sin(PI*u);
      }else if(sink==2.){
        y=y*.75+1.14*(1.-exp(-u*4.8))+.58*sq(u)+.18*sin(9.*u+beat);
        q*=.36+.44*u;
      }
      p=vec3(q.x,y,q.y);
    }else if(family==2.){
      // A pendant with a broad foot that accelerates, stretches and
      // flattens against the floor immediately before the first impact.
      float a=TAU*u;
      float fall=surge.z,form=surge.w;
      float z=(v-.5)*PI;
      float w=sin(z);
      float span=cos(z)*(.78-.28*w+.02*sin(a*6.+4.*beat)+.023*sin(12.*a+v*6.+beat));
      span*=mix(.72,1.08,form)*(1.-.23*fall);
      vec2 q=dir(a)*span;
      q+=vec2(.08*sin(4.*w+beat*2.),.06*cos(w*3.-beat))*w*w;
      p=vec3(q.x,2.58-1.08*fall+(1.32+.14*fall)*w*form,q.y);
    }else{
      // First shell carries a low outward wave. The second pulls out
      // independently timed, steep jets as the material begins to tear.
      float a=TAU*u;
      bool second=family>3.5;
      float age=max(0.,second?surge.y:surge.x);
      float summit=mode==5.?1.:0.;
      float points=second?mix(4.,6.,summit):11.;
      if(mode==0.&&second)age*=.84;
      if(mode==0.||mode>=6.){
        points+=floor(5.*fract(seed*7.26))-2.;
        a+=.14*sin(a*3.+seed)+.057*cos(11.*a+seed*3.)+seed;
      }
      float spout=pow(sat(.5+.5*cos(a*points+PI+.17*sin(3.*a))),second?4.7:2.1);
      float storm=sin(7.*a+2.1)+.52*cos(19.*a+.4)+.26*sin(37.*a-3.);
      float flight=sat(age*(second?.85:1.13)/(.64+.36*spout+.074*storm+.31*summit));
      float arc=bell(flight);
      float y=arc*(second?1.31+2.16*spout:1.17+.65*spout);
      y*=1.+.16*storm+.43*summit;
      float width=1.-exp(-age*(second?4.7:7.8));
      float r=.27+width*(2.65+.21*storm+spout*(second?1.6:.62));
      float radius=r*(.62+v*.39-.12*sin(PI*v))+.11*sin(a*17.+v*6.)*arc;
      float wavelet=sin(a*23.+v*9.-beat*6.)+.41*sin(37.*a+v*6.+2.*beat);
      // Surface tension curls the lip back towards its own wake.
      float tip=smoothstep(.71,1.,v);
      float curl=arc*spout;
      radius+=curl*(.44*tip-.42*sin(PI*v));
      float bend=.114*curl*sin(3.*a-.61)*v+.027*wavelet*arc;
      vec2 q=dir(a+bend)*(radius+.095*wavelet*arc);
      q+=breeze*.033*arc*v;
      if(mode==0.||mode>=6.){
        float skew=sin(a*3.+seed);
        if(second){
          float fan=mode==7.||mode==9.?1.:0.;
          float column=mode==6.||mode==8.?1.:0.;
          float back=mode==0.?1.-smoothstep(.0,.32,age):0.;
          q*=mix(1.-.72*back,.46,column);
          if(mode==0.){
            q=mat2(dir(.86*age*v),dir(PI*.5+.86*age*v))*q;
            y*=1.14+.26*cos(a*2.+seed);
          }
          q.y*=1.-.51*fan;
          q.x+=arc*(fan*1.76+v*skew*.57);
          y*=1.24+.32*skew+.37*column;
        }else if(mode==0.)q*=1.-.61*smoothstep(.22,.56,age);
      }
      p=vec3(q.x,.06+y*(v+.18*sin(PI*v))+.12*wavelet*v*arc-.18*tip*tip*curl,q.y);
    }
    // A small displacement feeds both the soft silhouette and the glints.
    float local=noiseAt(p.xz*1.8+p.y*vec2(.74,-.45)+dir(beat)*2.).x-.5;
    p+=chaos*local*vec3(.118,.134,.097)*(family==2.?.41:1.);
    return p;
  }
`;var gi=[`
    attribute vec2 part;
    varying vec4 skin;
    varying vec3 eye;
    ${gs}
    void main(){
      float side=part.y,kind=part.x,u=uv.x;
      float v=uv.y*2.-1.,f=u;
      if(kind==1.)f=.76+.54*u;
      if(kind>=2.)f=.22+.32*u;
      // Derive the lag from the speed along the curve, including the climb.
      float speed=length(swimPath(seconds+.05,side)-swimPath(seconds-.05,side))*10.;
      float lag=clamp(1.69/max(.1,speed),.22,.55);
      float t=seconds-f*lag;
      vec3 p=swimPath(t,side),n=unit(swimPath(t+.012,side)-swimPath(t-.012,side));
      vec3 b=unit(cross(n,vec3(0.,1.,.04))),up=unit(cross(b,n));
      float flap=sin(f*7.7-beat*5.+side);
      float scale=(.65+.35*life)*(.96+.076*side);
      float radius=(.341-.29*f)*sqrt(bell(f));
      vec2 local=vec2(radius*cos(v*PI),radius*1.47*sin(v*PI));
      if(kind==1.){
        local=vec2(.113*v,.53*v*(u+.04))*(1.-.73*sq(1.-abs(v))*u);
        p+=n*(.38*sq(1.-abs(v))*u)*scale;
      }
      if(kind>=2.){
        float spread=kind==2.?1.:-1.;
        local=vec2(spread*(.16+.39*u*sqrt(bell(uv.y))),.15*v-.16*u+.12*flap);
      }
      p+=scale*(b*(local.x+.145*f*f*flap)+up*local.y);
      vec4 mv=modelViewMatrix*vec4(p,1.);
      eye=mv.xyz;
      skin=vec4(u,v,kind,side);
      gl_Position=projectionMatrix*mv;
    }`,`
    varying vec4 skin;
    varying vec3 eye;
    void main(){
      vec3 n=unit(cross(dFdx(eye),dFdy(eye)));
      float edge=pow(1.-sat(abs(dot(unit(eye),n))),2.);
      float u=skin.x,v=skin.y;
      float wave=haze(skin.xy*vec2(4.,3.)+skin.w*5.);
      float ribs=.5+.5*cos(78.*u+7.*abs(v)+2.*wave);
      float line=exp(-54.*abs(sin(v*PI)-.12-.07*sin(u*11.)));
      bool fin=skin.z>.5;
      float light=.18+.49*sat(dot(n,unit(vec3(-.2,.78,.62))))+.41*wave;
      vec3 tint=skin.w<0.?mix(sea,white,.42):mix(vec3(1.,.26,.012),white,.08);
      vec3 col=mix(deep*.28,tint,light*light)*(.68+.19*ribs);
      float patches=smoothstep(.46,.69,wave+.12*sin(17.*u+v*5.));
      col=mix(col,white*.82,.64*patches);
      col+=tint*(line*.99+edge*1.58)+white*.42*pow(wave,3.);
      float alpha=.78;
      vec2 iris=vec2((u-.136)*6.7,sin(v*PI)-.31);
      float eyeSpot=length(iris);
      col+=tint*.38*exp(-270.*sq(eyeSpot-.158));
      col*=.091+.909*smoothstep(.108,.158,eyeSpot);
      col+=white*1.6*exp(-1170.*dot(iris+.042,iris+.042));
      if(fin){
        float ray=.5+.5*cos(v*40.+u*4.);
        col=mix(tint,white,.24*u)*(.61+ray*.72+edge);
        alpha=(1.-.76*u)*(.4+.56*ray)*fade(.92,1.,u);
      }
      gl_FragColor=vec4(grade(col),alpha*life);
      FINAL
    }`];var xi=[qo+`
    attribute vec2 stream;
    varying vec4 sheet;
    varying vec3 point,normalEye,eye;
    void main(){
      float layer=stream.x,arm=stream.y;
      float u=uv.x,v=uv.y;
      if(layer>.0){
        v=.5+.36*sin(u*6.28*1.7-beat*2.+layer*2.7)+(v-.5)*.24;
      }
      vec3 p=currentAt(family,u,v,layer,arm);
      point=p;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      eye=mv.xyz;
      vec3 n=vec3(0.);
      if(detail>.5){
        float eps=.0028;
        vec3 dx=currentAt(family,u+eps,v,layer,arm)-p;
        vec3 dy=currentAt(family,u,v+eps,layer,arm)-p;
        n=unit(cross(dx,dy));
      }
      normalEye=normalMatrix*n;
      sheet=vec4(uv,layer,arm);
      gl_Position=projectionMatrix*mv;
    }`,`
    varying vec4 sheet;
    varying vec3 point,normalEye,eye;
    // Signed distances to the walls of individual bubbles within each crest.
    float suds(vec2 coord){
      vec2 grain=noiseAt(floor(coord));
      vec2 p=fract(coord)-.5+.25*(grain-.5);
      float d=length(p)-(.12+.26*grain.r);
      float aa=clamp(.65*fwidth(d),.025,.34);
      float wall=fade(.012,.036+aa,abs(d));
      return mix(.37+.62*smoothstep(-aa,aa,d)+.47*wall,1.,smoothstep(.19,.32,aa));
    }
    void main(){
      float x=sheet.x,y=sheet.y,layer=sheet.z;
      float v=2.*y-1.;
      bool crown=family>2.5;
      bool drop=family==2.;
      bool bowl=family==1.&&sheet.w>2.5;
      float age=family<3.5?surge.x:surge.y;
      vec2 advect=dir(beat)*vec2(.68,.24);
      vec2 flow=vec2(8.7*x,y*1.59)+vec2(0.,sheet.w*4.8+seed)+advect;
      if(drop||crown)flow=point.xz*1.4+vec2(.82,-.24)*point.y+advect;
      if(bowl){
        vec2 st=mode==0.?dir(orbit.y*(5.6*y-beat)):dir(4.62*y+(sink==1.?-beat:beat));
        flow=mat2(st,vec2(-st.y,st.x))*point.xz*1.16+.053*advect;
      }
      // Stretch the short-wave perturbations along the streamlines. A
      // second, finer field perforates the top film at the end of a flight.
      vec2 offset=noiseAt(2.17*flow);
      vec2 map=flow+offset*.27+.12*noiseAt(4.7*flow+offset*.92);
      float a=noiseAt(map*vec2(3.2,5.3)).x;
      vec2 mid=noiseAt(map*vec2(7.5,12.)+advect+.81*a);
      vec2 tiny=noiseAt(map*29.+mid*.7);
      float h=.49*a+.29*mid.r+.16*tiny.g+.06*tiny.r;
      float rip=.5*(mid.r+tiny.g);
      float waves=h-.5;
      float support=min(y,1.-y);
      float edgeDist=support-.024;
      float decay=.0;
      if(crown){
        decay=smoothstep(.22,mode==5.?1.39:.93,age);
        edgeDist=1.-y-.015;
      }
      edgeDist+=.21*waves+.067*(tiny.r-.5);
      float lace=fade(.015,.097,abs(edgeDist));
      float tear=h-.15+support*.21-.155*pow(abs(v),4.);
      if(crown)tear=h-.19-.35*decay-.16*pow(y,3.);
      if(drop){
        tear=h-.19-.11*pow(y,3.);
        lace=.18*pow(abs(v),5.);
        edgeDist=.45;
      }
      float aa=clamp(.57*fwidth(tear),.018,.17);
      float holes=smoothstep(-aa,aa,tear);
      float rim=fade(0.,.04+aa,abs(tear));
      float mask=smoothstep(-.012,.037+aa*.39,edgeDist)*holes;
      float body=1.;
      if(family==0.){
        float split=(1.-stage.x)*(.68+.32*cos(3.15*v));
        if(mode!=4.)mask*=smoothstep(.0,.08,min(x,1.-x));
        mask*=smoothstep(-.29,.21,abs(x-.5)+.48*h-split*.86);
        body*=.3+.7*stage.x;
      }else if(family==1.){
        mask*=smoothstep(.0,.14,min(x,1.-x));
      }else if(crown){
        mask*=smoothstep(.0,.18,y)*fade(.56,1.,decay);
      }
      mask*=smoothstep(.014,.19,point.y)*life;
      // Use the surface frame for smooth highlights, then perturb it with
      // filtered normal detail. No normal or reflection maps are needed.
      vec3 V=unit(-eye);
      vec3 n=unit(cross(dFdx(eye),dFdy(eye)));
      vec3 surf=dot(normalEye,V)<0.?-normalEye:normalEye;
      if(detail>.5)n=unit(mix(n,surf,.91));
      vec2 shift=(mid-.5)*.64+(tiny-.5)*.35;
      n=unit(n+vec3(shift*chaos*(drop?.72:1.),.14*waves));
      float cosine=abs(dot(V,n));
      vec3 R=reflect(-V,n);
      vec3 T=refract(-V,n,.7502);
      float fresnel=.022+.978*pow(sat(1.-cosine),3.89);
      float sky=smoothstep(-.16,.33,R.y+.27*waves);
      vec3 lightA=unit(vec3(-.6,.59,.56)),lightB=unit(vec3(.4,.69,-.74));
      float hot=sat(dot(R,lightA)),rimLight=sat(dot(R,lightB));
      float spec=pow(hot,95.)*2.5+pow(rimLight,116.)*2.8;
      float crest=pow(hot,18.)+.83*pow(rimLight,23.);
      vec3 env=mix(deep*.21,white*(.24+.19*h),sky)+white*crest;
      // Beer attenuation through the body and focusing of transmitted light.
      float path=(.18+.63*bell(y)+.17*mid.g)/max(.37,abs(dot(n,T)));
      vec3 trans=exp(-vec3(2.4,.86,.46)*path);
      float caustic=exp2(-24.*abs(h-.59+.08*T.x));
      float burn=exp2(-45.*abs(h-.42-.11*offset.y));
      float back=.41+.51*sky+.34*waves;
      vec3 color=mix(deep*.36,sea*(.43+back*.51),trans*.78+.12);
      color+=white*(.011+.028*burn+.079*caustic)*trans;
      color=mix(color,env,.10+.48*fresnel);
      float foam=sat(.54*lace+.55*rim+.63*smoothstep(.625,.81,h+.106*mid.g));
      float filigree=fade(.008,.047,abs(.64-h-.17*mid.g));
      foam=sat(foam+.19*filigree*(.11+abs(v))+.16*layer);
      if(drop)foam*=.08+.5*pow(abs(v),6.);
      if(crown)foam=sat(foam+.64*pow(y,5.)+.13*decay);
      if(detail>.5)foam*=suds(map*14.5+mid*.54);
      color=mix(color,white*(.45+.53*back+.26*tiny.r),sat(foam));
      color+=white*(spec*.78+.12*crest+.14*fresnel+.08*rim);
      float transmission=.48+.22*h+.29*foam+.21*fresnel+.13*rim;
      if(crown)transmission+=.17;
      if(drop){
        float centerY=mode==0.?mix(.55,2.58,surge.w)-1.12*surge.z:2.58-1.08*surge.z;
        float center=length(vec2(point.x,point.y-centerY));
        color+=white*(.26*exp(-2.87*center)+.21*fresnel);
        transmission+=.14;
      }
      if(bowl){
        float depth=smoothstep(.0,.54,y);
        mask=life*fade(.79,.99,y+.13*waves);
        transmission=.94;
        color=mix(deep*.036,color*.61,depth);
        color+=white*depth*(.08*filigree+.09*crest);
      }
      if(mode==0.||mode>=6.){
        float depthFade=smoothstep(.13,1.17,point.y);
        float network=exp(-31.*abs(h-.44+.093*mid.g));
        color*=.62+.31*depthFade+.21*sky;
        color+=sea*(.36+.44*network)*transmission;
        color+=white*(.19*network+.12*spec+.24*lace)*depthFade;
        transmission+=.15;
        if(mode==0.&&family==0.){
          float silk=exp(-19.*abs(v-.47+.24*sin(9.*x+beat*2.)+.19*waves));
          vec3 gleam=sheet.w>.5?vec3(1.,.38,.048):sea;
          float tip=smoothstep(.15,.83,x);
          color=mix(color,gleam*(1.32+.56*crest),.38*tip*silk);
          color+=gleam*(.071+.94*silk)*tip;
        }
        if(mode==0.&&bowl){
          float eyeDepth=smoothstep(.0,.27,y);
          color=mix(deep*.024,color*(.46+.33*y),eyeDepth);
          transmission=1.;
        }
      }
      if(look==2.)color+=white*(.18*filigree+.11*lace);
      if(look==3.){
        color=mix(mix(deep,sea,smoothstep(.39,.5,h)),white,smoothstep(.46,.51,foam+.38*fresnel));
        transmission+=.34;
      }
      gl_FragColor=vec4(grade(color),mask*body*sat(transmission));
      FINAL
    }`],yi=[qo+`
    attribute vec4 pick;
    varying vec4 edge;
    vec3 guide(float u){
      float layer=pick.w;
      float side=step(.5,pick.x);
      float v=mix(.069,.93,side)+.042*sin(21.*u+beat*2.+pick.y*TAU);
      float arm=family==1.?floor(pick.z*3.):mode==0.?floor(pick.z*2.):0.;
      vec3 p=currentAt(family,u,v,layer,arm);
      p.y+=.14*pick.y*sin(PI*u);
      p.xz+=.144*pick.z*dir(beat+u*11.+pick.x*TAU);
      return p;
    }
    void main(){
      float u=uv.x;
      vec3 p=guide(u);
      vec3 d=mat3(modelViewMatrix)*(guide(min(u+.002,1.))-guide(max(u-.002,0.)));
      vec2 n=vec2(-d.y,d.x)/max(.000001,length(d.xy));
      vec4 mv=modelViewMatrix*vec4(p,1.);
      float w=(.013+.046*pick.y*pick.y)*sqrt(bell(u));
      mv.xy+=n*position.y*w*length(modelViewMatrix[0].xyz);
      edge=vec4(u,position.y,pick.y,p.y);
      gl_Position=projectionMatrix*mv;
    }`,`
    varying vec4 edge;
    void main(){
      float u=edge.x;
      float n=noiseAt(vec2(u*68.,edge.z*115.)+2.*dir(beat)).x;
      float core=exp(-sq(edge.y)*6.8);
      float a=bell(u)*core*(.093+.59*n)*life*smoothstep(.04,.31,edge.w);
      if(family==0.)a*=stage.x;
      gl_FragColor=vec4(white*.57,a);
      FINAL
    }`];var xs=[qo+`
    attribute vec4 pick;
    varying vec4 mist;
    varying vec2 mote;
    void main(){
      float a=pick.x*TAU,b=pick.y,c=pick.z,f=pick.w;
      float age=fract(c+phase*(3.+floor(f*8.)));
      float large=step(.967,f);
      float leap=bell(age);
      vec3 p,velocity;
      float visibility=1.;
      if(family>2.5){
        float second=step(3.5,family);
        float ageS=mix(surge.x,surge.y,second);
        float maxTime=mix(1.,1.62,second)+.37*step(4.5,mode);
        age=sat((ageS-.26*c*c)/(maxTime*(.42+.63*b)));
        leap=bell(age);
        float outward=(.88+age*(3.28+1.49*c))*(.48+.65*f);
        vec2 vec=dir(a);
        float amp=.24+sq(b)*(2.3+1.85*second+step(4.5,mode));
        p=vec3(vec.x*outward,.11+leap*amp,vec.y*outward);
        if(mode==0.||mode>=6.){
          p.y*=1.04+.26*sin(a*3.+seed)+.26*second;
          if(second>.5){
            if(mode==6.||mode==8.)p.xz*=.56;
            if(mode==7.||mode==9.)p.x+=leap*1.79;
          }else if(mode==0.)p.xz*=1.-.61*smoothstep(.22,.56,ageS);
        }
        velocity=vec3(vec.x,amp*(1.-2.*age),vec.y);
      }else{
        float u=pick.x,layer=step(.84,f);
        float v=mix(.064,.93,step(.5,b))+.06*(f-.5);
        float arm=family==1.?floor(f*3.):mode==0.&&family==0.?floor(f*2.):0.;
        if(family==2.)v=.12+.88*b;
        p=currentAt(family,u,v,layer,arm);
        vec3 along=currentAt(family,u+.007,v,layer,arm)-p;
        float scatter=.27+.69*c;
        vec2 outwards=dir(34.*b+beat+u*5.);
        float leapHeight=leap*scatter;
        velocity=unit(along)*.56+vec3(outwards.x*.41,1.31-2.85*age,outwards.y*.41);
        if(family==2.){
          p.xz*=.91+age*.5;
          p.y+=leapHeight*.34*surge.w;
        }else{
          p+=velocity*age*scatter+vec3(0.,leapHeight*.47,0.);
          if(family==0.)visibility=stage.x;
        }
      }
      p.xz+=breeze*age*age*(.041+.099*large);
      vec4 mv=modelViewMatrix*vec4(p,1.);
      vec2 d=(mat3(modelViewMatrix)*velocity).xy;
      d/=max(.0001,length(d));
      float size=mix(.0051+.014*sq(sq(f)),.18+.42*b,large);
      size*=mix(1.,1.42,step(2.5,look));
      float stretch=mix(1.2+1.18*length(velocity),1.,large);
      mv.xy+=(d*position.x*stretch+vec2(-d.y,d.x)*position.y)*size*length(modelViewMatrix[0].xyz);
      mist=vec4(position.xy,leap*smoothstep(.04,.31,p.y)*visibility,large);
      mote=vec2(age,b);
      gl_Position=projectionMatrix*mv;
    }`,`
    varying vec4 mist;
    varying vec2 mote;
    void main(){
      vec2 p=mist.xy;
      float d=length(p*vec2(1.,1.-.19*p.x));
      float aa=clamp(.65*fwidth(d),.037,.61);
      float r=d-.74;
      float alph=fade(-aa,aa,r);
      vec3 color=mix(sea,white,.43+.45*smoothstep(-.46,.0,r));
      color+=white*(.73*exp(-19.*dot(p-.18,p-.18))+.46*exp(-28.*r*r));
      if(mist.w>.5){
        float steam=haze(p*2.9+mote*17.+dir(beat));
        alph=fade(.06,.98,d)*(.23+.81*steam)*.038;
        color=mix(sea,white,.68);
      }
      gl_FragColor=vec4(grade(color),alph*mist.z*life*.57);FINAL
    }`],bi=[`
    attribute vec4 pick;
    varying vec3 norm;
    varying vec2 debris;
    void main(){
      float a=pick.x*TAU;
      float lift=pick.y;
      float t=max(0.,surge.y-.12*pick.z);
      float f=t/(.43+.75*lift);
      float flight=sat(f),bounce=sat((f-1.)*4.76);
      float land=flight+.08*bounce;
      float size=.028+.118*sq(pick.w);
      float height=bell(flight)*(.35+2.68*sq(lift))+.11*lift*bell(bounce);
      float distance=(.47+pick.z*3.21)*(.12+.88*land);
      vec3 shape=position*vec3(1.,.51,.85);
      shape.x+=.32*shape.y+.18*shape.z;
      float roll=(1.-land)*(2.+pick.z*15.);
      vec2 q=dir(roll);
      shape.xy=mat2(q,q.yx*vec2(-1.,1.))*shape.xy;
      q=dir(a+land*pick.z*8.);
      shape.xz=mat2(q,q.yx*vec2(-1.,1.))*shape.xz;
      vec2 origin=dir(a)*distance;
      vec3 p=vec3(origin.x,.085+.36*size+height,origin.y)+shape*size;
      norm=normalMatrix*unit(shape);
      debris=vec2(pick.z,smoothstep(0.,.061,t)*fade(1.86+pick.x*.15,2.52,t));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,`
    varying vec3 norm;
    varying vec2 debris;
    void main(){
      vec3 n=unit(norm);
      float shade=sat(dot(n,unit(vec3(-.6,.68,.54))));
      float light=pow(shade,29.);
      vec3 color=mix(deep*.24,sea*.34,shade)+white*(.025*debris.x+.42*light);
      gl_FragColor=vec4(color,debris.y);FINAL
    }`],wi=[`
    varying vec2 delta;
    void main(){
      float height=mode==0.?mix(.55,2.58,surge.w)-1.12*surge.z:2.58-1.08*surge.z;
      vec4 mv=modelViewMatrix*vec4(0.,mix(height,.43,smoothstep(-.037,.0,surge.x)),0.,1.);
      mv.xy+=position.xy*vec2(6.6,4.2)*length(modelViewMatrix[0].xyz);
      delta=position.xy*vec2(1.57,1.);
      gl_Position=projectionMatrix*mv;
    }`,`
    varying vec2 delta;
    void main(){
      float d=length(delta);
      float core=.00072/(.00058+sq(d));
      float glow=.35*exp(-d*7.);
      float flare=.41*exp(-260.*abs(delta.y)-2.9*abs(delta.x))*fade(.47,1.47,abs(delta.x));
      float beam=exp(-92.*abs(delta.x)-8.*abs(delta.y));
      float flash=step(0.,surge.x)*exp(-surge.x*12.)+step(0.,surge.y)*exp(-surge.y*9.);
      float gleam=core+glow+.57*flare+.21*beam+flash*.36*fade(0.,.79,d);
      gl_FragColor=vec4(white*lumens*3.,gleam*fade(.67,1.,d)/3.);
      FINAL
    }`];import*as Zt from"three";var ki=`
  float caustics(vec2 x,float time){
    vec2 p=x*2.7;
    vec2 st=vec2(cos(time),sin(time));
    p+=sin(p.yx*1.14+st*2.7+sin(p*.81-st));
    vec2 rays=sin(p*2.11-st*2.2)+cos(p.yx*1.74+st*2.);
    float d=abs(rays.x*rays.y-.064);
    float aa=clamp(fwidth(d)*.67,.029,.49);
    return (.059/(.059+d))*(1.-smoothstep(.15,.55,aa));
  }
`,zi=[`
    varying vec2 ground;
    void main(){
      ground=position.xy*6.16;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(ground.x,.074,ground.y,1.);
    }`,ki+`
    varying vec2 ground;
    float rings(float r,float radius,float len){
      float x=r-radius;
      float pressure=sin(17.3*x);
      float filterWidth=clamp(fwidth(x)*17.3,.0,3.8);
      float freq=mix(pow(sat(pressure),4.),.13,smoothstep(1.13,3.4,filterWidth));
      return fade(.02,len,abs(x))*(.02+freq*.43);
    }
    void main(){
      vec2 p=ground;
      float r=length(p);
      vec2 shift=dir(beat);
      float a=noiseAt(p*1.7+shift).x;
      vec2 q=p+.37*noiseAt(p*2.47+shift+a);
      float cloud=haze(q*1.38+shift);
      float w=haze(q*4.8+.51*shift);
      float wave=0.;
      if(mode==1.||mode==4.){
        float s=fract(phase*(mode==0.?8.:4.));
        float r1=length(p-vec2(-1.43,.85));
        float r2=length(p-vec2(1.93,-.7));
        wave+=rings(r1,s*3.1,1.08)*bell(s);
        s=fract(s+.39);
        wave+=rings(r2,3.45*s,.94)*bell(s);
      }else if(mode==0.){
        float turn=orbit.y*(atan(p.y,p.x)-orbit.x)-beat+1.32*r+.34*cloud;
        float trace=pow(.5+.5*cos(3.*turn),6.);
        wave=trace*stage.y*fade(3.21,5.11,r)*smoothstep(.41,2.,r);
      }
      float warp=r+.124*(w-.5);
      float imprint=stage.y*(.46+.33*cloud);
      float pull=.5+.5*cos(beat);
      float swirl=stage.y*rings(warp,3.48+pull,1.17);
      float impact=0.;
      if(surge.x>=0.){
        float stroke=surge.x;
        float echo=surge.y;
        impact=rings(warp,3.73*(1.-exp(-3.2*stroke))+stroke,1.19)*fade(.56,2.,stroke);
        if(echo>0.)impact+=rings(warp,3.7*(1.-exp(-2.85*echo))+.9*echo,1.53)*fade(.65,2.1,echo);
        impact+=.78*exp(-sq(warp-2.8)*1.5)*fade(.17,1.6,max(0.,echo))*smoothstep(.0,.11,stroke);
      }
      float area=fade(2.94,5.93,r+.87*(cloud-.5));
      float sheen=caustics(p+.24*shift+.14*noiseAt(q*3.4),beat);
      float caustic=sheen*(.082+.17*imprint+.16*impact)*area;
      float reflection=lumens*exp(-sq(p.x)*2.6-.41*sq(p.y-.52))*(.09+.27*cloud);
      float luster=(wave+swirl+impact)*(.117+.49*cloud);
      vec3 color=mix(deep,sea,.12+.18*cloud+.23*imprint);
      color+=white*(luster*.73+caustic+.041*w+reflection);
      float alpha=sat(.071+.28*cloud+.68*luster+.18*imprint+.51*impact+caustic+reflection);
      gl_FragColor=vec4(grade(color),wet*alpha*area);
      FINAL
    }`];function ys(s,t){if(t.mod||!["splash","ripple","fountain","wave","waterfall"].includes(t.kind)||t.lod>1)return()=>{};let e=t.colors.map(f=>new Zt.Color(f)),a={life:{value:1},clock:{value:0},gust:{value:new Zt.Vector2},sea:{value:e[1]},white:{value:e[2]}},o=new Zt.ShaderMaterial({uniforms:a,transparent:!0,side:Zt.DoubleSide,forceSinglePass:!0,depthWrite:!1,blending:Zt.AdditiveBlending,vertexShader:`
      varying vec2 ground;
      void main(){
        ground=position.xy*4.22;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(ground.x,.089,ground.y,1.);
      }`,fragmentShader:`
      uniform vec3 sea,white;
      uniform float life,clock;
      uniform vec2 gust;
      varying vec2 ground;
      ${ki}
      void main(){
        vec2 p=ground;
        float r=length(p);
        float m=caustics(p-gust*.07,clock);
        float b=caustics(p*.71+.82+gust*.014,clock*.71+.3);
        float edge=1.-smoothstep(1.27,4.14,r+.19*sin(p.x*3.+clock));
        float weight=(m*.16+b*.07+pow(max(m,b),4.)*.073)*edge;
        gl_FragColor=vec4(mix(sea,white,.72),life*weight);
        #include <colorspace_fragment>
      }`}),l=new Zt.Mesh(new Zt.PlaneGeometry(2,2),o);return l.name="Current / caustic film",l.frustumCulled=!1,l.renderOrder=2,s.add(l),(f,p=0,c=0)=>{if(a.clock.value=f*.91,a.gust.value.set(p,c),!t.loop){let d=f/(t.duration||3);a.life.value=Zt.MathUtils.smoothstep(d,0,.086)*(1-Zt.MathUtils.smoothstep(d,.69,1))}}}import*as Xo from"three";function Ho(s,t){let{start:e,batch:a,fine:o,glow:l,shade:f}=Da(s,t),p=o?63:26,c=a(pa(0,t.id,.27),"dark",p),d=a(new Xo.OctahedronGeometry(1),"plasma",p),n=a(pa(0,t.seed,.28),"basalt",p),{cos:h,sin:w,PI:G}=Math;return(M,v,T,m,A)=>{if(e(M,v),c.begin(),d.begin(),n.begin(),M<0)return;let S=A*(1-Math.exp(-M*8.6)),k=1-Xo.MathUtils.smoothstep(M,.24,1.93);f.add(T,.048,m,7*S,6*S,1,-G/2),l.add(T,.11,m,4*S*k,4*S*k,1,-G/2);for(let u=0;u<p;u++){let x=u*2.39996+t.seed*.27,b=.5+.5*w(37.1*u+t.seed),F=S*(.54+b*1.77),z=M*6*Math.exp(-M*5),O=(.32+.14*h(u*83))*S,ie=(.15+.72*z)*w(u*53.41),ae=T+F*h(x),N=m+F*w(x);c.add(ae,.06+O*(.32+z),N,O*1.52,O*.68,O,u*.18,-x,ie),d.add(ae,.089,N,O*2.5,O*.31*k,O*.47,0,-x,.05);let W=M*(3+5*b-7.5*M);W>0&&n.add(T+(F+M*2.1)*h(x),W*A,m+(F+M*2.1)*w(x),O*.33,O*.48,O*.53,x+M*7,u,M*4)}}}import{MathUtils as Vl}from"three";var{sin:Ao,cos:So,min:qi,max:Il,exp:Mi,PI:Ai}=Math,Ti=2*Ai,Po=Vl.smoothstep,jl=(s,t,e)=>qi(1,Il(0,(s-t)/(e-t))),za=(s,t,e,a,o)=>Po(s,t,e)*(1-Po(s,a,o));function Si(s,t,e,a,o){let l=t.variant,f=t.loop?e/t.duration%1:qi(1,e/t.duration),p=f*t.duration,c=l===0?f*Ti*3:t.loop?f*Ti*(l===2?2:1):p*1.76,d=l===0?7.29:l===3?2.09:l===5?.24:100,n=l===0?7.85:l===3?2.65:l===5?.72:100,h=p-d,w=p-n;s.seconds.value=p,s.phase.value=f,s.beat.value=c,s.breeze.value.set(a,o);let G=0,M=0,v=0,T=1,m=1,A=1,S=1,k=0;if(l===0){let z=s.seed.value;s.orbit.value.set(.31*Ao(z*16.8),So(z*8.21)<0?-1:1,1+.11*Ao(z*3.1),1+.14*So(z*2.7));let O=t.repeat?1:za(p,0,.4,9.54,10.4);G=O*(1-za(p,6.91,7.56,8.18,9.52)),M=O*(1-.38*za(p,1.25,3.62,6.9,8.97)),A=za(p,1.15,3.51,4.05,6.65),S=za(p,4.11,6.53,7.02,7.63),s.wet.value=O}else l===1||l===4?(G=1,s.orbit.value.set(Ai*.5+.37*Ao(c),1.31+.183*So(c),2.88+.12*Ao(2*c),5.24+.52*So(2*c))):l===2&&(M=1,A=.97+.06*Ao(c),S=1.48+.38*So(c));(l===0||l===3)&&(T=jl(h,l===0?-.41:-.33,0)**2,v=Po(h,l===0?-2.41:-2.09,l===0?-.79:-.78),k=za(h,l===0?-1.91:-2.09,-.71,-.54,-.09)*.6+.34*v*(1-Po(h,-.05,.05)));let u=v*(1-Po(h,-.02,l===0?.17:.061)),x=za(h,-.001,.039,.41,.98),b=za(w,-.001,.051,l===5?1.06:.84,l===5?2.12:1.75),F=l===5?za(w,-.001,.04,1.72,2.85):za(w,-.001,.04,1.31,2.27);return h>=0&&(k+=1.13*Mi(-h*13)),w>=0&&(k+=1.21*Mi(-w*10)),s.stage.value.set(m,M,A,S),s.surge.value.set(h,w,T,v),s.lumens.value=k,l!==0&&(s.wet.value=t.loop?.84:za(f,0,.039,.84,1)),[G,M,u,x,b,F]}function Pi(s){let t=s>>>0;return()=>(t=Math.imul(t,1664525)+1013904223>>>0)/4294967296}function Bl(s){let t=Pi(s),e=new Uint8Array(16384*2);for(let o=0;o<e.length;o++)e[o]=Math.floor(t()*256);let a=new He.DataTexture(e,128,128,He.RGFormat);return a.wrapS=a.wrapT=He.RepeatWrapping,a.magFilter=a.minFilter=He.LinearFilter,a.needsUpdate=!0,a}function bs(s,t,e,a){let o=new He.InstancedBufferGeometry().copy(s);return o.instanceCount=a.length/e,o.setAttribute(t,new He.InstancedBufferAttribute(a,e)),o}function Fi(s,t){let e=He.MathUtils.clamp(t.lod|0,0,3),a=t.variant,o=t.seed??t.id,l={natural:1,stylized:2,toon:3}[t.style]||0,f=u=>({value:u}),[p,c,d]=t.colors.map(u=>new He.Color(u)),n={deep:f(p),sea:f(c),white:f(d),breeze:f(new He.Vector2),seconds:f(0),phase:f(0),beat:f(0),orbit:f(new He.Vector4),stage:f(new He.Vector4),surge:f(new He.Vector4),detail:f(e<2?1:0),look:f(l),mode:f(a),grain:f(Bl(o)),seed:f(o%239*.063),sink:f(t.id===168?1:t.id===607?2:0),chaos:f(Math.min(2,t.turbulence??1)),wet:f(1),lumens:f(0)},h=[];function w(u,x,b,F,z=-1,O=!1){let ie={...n,family:f(z),life:f(1)},ae=vi+`uniform float family,life;
`,N=new He.ShaderMaterial({name:"Current \xB7 "+u,uniforms:ie,side:He.DoubleSide,transparent:!0,forceSinglePass:!0,depthWrite:!1,blending:O?He.AdditiveBlending:He.NormalBlending,vertexShader:ae+b[0],fragmentShader:ae+b[1].replace("FINAL",`
#include <colorspace_fragment>
`)}),W=new He.Mesh(x,N);return W.name=N.name,W.renderOrder=F,W.frustumCulled=!1,s.add(W),z>=0&&h.push([W,z,ie.life,b]),W}let G=u=>Math.max(31,Math.round(u*Math.min(2.4,t.density??1)*[1,.89,.73,.68][l]));function M(u,x,b){let F=Pi(o+b*3571);return bs(u,"pick",4,Float32Array.from({length:4*x},F))}w("Wet reflected light",new He.PlaneGeometry(2,2),zi,1);function v(u,x,b){let F=u===1,z=u===2,O=u===0,ae=Math.round((z?104:F?112:O?171:196)*[1,.73,.5,.31][e]),N=z?[57,36,26,19][e]:[26,19,14,9][e],W=F&&(n.sink.value||a===0)?[0,3]:[];for(let E=0;E<(F?3:O&&a===0?2:1);E++)W.push(0,E),O&&e<3&&W.push(1,E);let U=new He.PlaneGeometry(2,2,ae,N);if(w(x,bs(U,"stream",2,new Float32Array(W)),xi,4,u),(O||F)&&e<3){let E=new He.PlaneGeometry(2,2,[118,84,48][e],1);w("Trailing foam",M(E,[11,8,5][e],2+u),yi,6,u,!0)}w(x+" / spray",M(new He.PlaneGeometry(2,2),G(b),10+u),xs,8,u,!0)}let T;if(a===0){let u=[];for(let x of[-1,1])for(let b=0;b<4;b++)u.push(b,x);T=w("Twin gliders",bs(new He.PlaneGeometry(1,1,e<2?50:26,e<2?17:9),"part",2,new Float32Array(u)),gi,3),T.material.depthWrite=!0}[0,1,4].includes(a)&&v(0,"Rolling arc",3300),(a===0||a===2||a>=6)&&v(1,"Three currents",3360),(a===0||a===3)&&v(2,"Pendant",1240);let m=a>=6||[0,3,5].includes(a),A=a===0||a===8?Ho(s,t):null,S,k;return m&&(v(3,"Primary wave",2670),v(4,"Blowout",3520),S=w("Luminous core",new He.PlaneGeometry(2,2),wi,7,-1,!0),S.material.depthTest=!1,a!==5&&(k=w("Dislodged stone",M(new He.IcosahedronGeometry(1,0),G(187),31),bi,9))),(u,x=0,b=0)=>{let F=(a>=6?mi:Si)(n,t,u,x,b);if(A&&A(n.surge.value.y,n.phase.value,0,0,.91),T){let z=F[0]*(1-He.MathUtils.smoothstep(u,6.42,7.21)+He.MathUtils.smoothstep(u,8.71,9.91));T.visible=z>.001,T.material.uniforms.life.value=z}for(let[z,O,ie,ae]of h)ie.value=F[O===4&&ae===xs?5:O],z.visible=ie.value>.001;S&&(S.visible=n.lumens.value>.006),k&&(k.visible=n.surge.value.y>0&&n.surge.value.y<2.53)}}import*as Yo from"three";var{sin:Kt,cos:fo,PI:ws,max:Ci,min:Vi}=Math,Ro=Yo.MathUtils.smoothstep,Fo=s=>s-Math.floor(s);function Ii(s,t){let{start:e,batch:a,fine:o,glow:l,shade:f}=Da(s,t),p=t.id,c=p===464||p===463,d=p===662||p===82,n=p===372||p===555,h=p===410||d||p===555||p===652,w=h?Ci(4,Math.round((d?17:11)*Vi(1,t.density))):1,G=Ho(s,t),M=a(pa(c?1:o?6:2,t.seed,n?.26:.18),c?"jewel":d?"plasma":"basalt",w),v=a(pa(0,t.seed,.28),c?"jewel":n?"dark":"basalt",w*28),T=a(new Yo.OctahedronGeometry(1),"light",o?920:290),m=a(pa(0,t.seed,.21),"plasma",o?390:142),A=Math.floor(o?765/w:260/w),S=x=>Fo(Kt(x*12.33+t.seed*37.711)*6712.815),k=p===373?-4.21:p===372?3.7:d?4.7:c?-1.35:n?.62:2.4,u=Array.from({length:w},(x,b)=>{let F=S(b)*2*ws,z=S(b+41),O=b===0?0:d?(z-.5)*8:fo(F)*(1+2.6*z),ie=b===0?0:Kt(F)*2.1,ae=h?(d?.067:.143)+S(b+14)*.23:p===411?.96:c?.71:.8;return{x:O,z:ie,radius:ae,slant:k+(h?(S(b+25)-.5)*(p===410?5.7:1.6):0),a:F,hit:b===0?.41:p===652&&b<3?[.41,.174,.792][b]:.18+.63*S(b*3+17)}});return(x,b,F)=>{let z=Fo(x/t.duration);e(x,z),M.begin(),v.begin(),T.begin(),m.begin(),G((z-.41)*t.duration,z,0,0,h?.53:1.22);for(let O=0;O<w;O++){let ie=u[O],{x:ae,z:N,a:W,radius:U,hit:E,slant:oe}=ie,X=z-E,R=1+X/(h?.36:.41);if(R<=0||X>.35)continue;let Z=Vi(1,R),D=1-Z**(d?1.1:1.73),_=Kt(Z*ws),B=5.81+.62*Kt(W),i=p===652?Kt(Z*6+W)*2:n?-.4:c?.26:1.05,r=U*Ro(R,0,.136)*(1-Ro(X,0,.072)),C=ae-D*oe+i*_+.025*b*_,g=r*.77+B*D+(p===372?1.24*_:0),Y=N+D*(1+Kt(W)*2)+.32*_*fo(W)+F*.05*_,j=Math.atan2(oe,B);if(M.add(C,g,Y,r,r*(p===463?2.45:c?1.38:1),r,c?.22:x*2.7,W+x,c?j:x),f.add(ae,.055,N,U*6*Ro(Z,.39,1),U*4,1,-ws/2),l.add(C,g,Y-.27,r*(n?1.6:4.7)),X>=0){let P=1-Ro(X,0,.27);l.add(ae,.21,N,U*8*P,2.1*U*P,1)}for(let P=0;P<A;P++){let V=P*2.39996+W,$=Fo(73.117*Kt(P*36.743+W)),q=Fo(x*(n?1.24:2.3)+$*17);if(X>0){let I=X/.35,H=U*(.37+(3.3+2.7*$)*I),Q=U*Ci(.01,I*(4+9*Fo(V)-12*I)),ce=.027*(1-I)*(.57+$);T.add(ae+H*fo(V),Q,N+H*Kt(V),ce,ce*(1+3*$),ce,P,V,V);continue}let L=r*(.68+.37*Kt(V*11)+.54*q),le=V+x*2.1+Kt(11*q+3*V)*.39*t.turbulence,ee=q*(d?3.4:n?1.34:c?2.82:4.32),ne=C-ee*oe/B+fo(le)*L+q*.06*b,ue=g+ee+r*.43*Kt(le*4),fe=Y+Kt(le)*L+q*.06*F,y=(1-q)*(.013+.022*$)*(h?.65:1);if(T.add(ne,ue,fe,y,y*(2+8*$),y,.12*Kt(V),0,j+.098*Kt(le)),P%3===0&&!n){let I=(.083+.132*$)*(1-q)*r;m.add(ne,ue,fe,I,I*(c?5.16:3.17),I,.1*fo(V),0,j+.145*Kt(V+x))}if(P<26&&!d){let I=r*(.07+$*.14);v.add(C+fo(V)*r,g+($-.22)*r*1.74,Y+Kt(V)*r,I,I*(c?4.6:1.32),I,x,V,j+.43*Kt(V))}}}}}import*as Nt from"three";function $l(s,t,e){let a=t.id===101||t.id===194||t.id===149?3:t.id===134?7:t.id===145?1:2,o=new Nt.InstancedBufferGeometry().copy(new Nt.PlaneGeometry(1,1,[150,111,76,45][t.lod],1)),l=new Nt.ShaderMaterial({uniforms:e,transparent:!0,side:Nt.DoubleSide,forceSinglePass:!0,depthWrite:!1,blending:Nt.AdditiveBlending,vertexShader:`
      uniform float tm,seed,chaos,period,steady;
      uniform vec2 breeze;
      varying vec3 ribbon;
      varying float wet;
      const float tau=6.2831853;
      const float lanes=${a}.;
      vec3 streamline(float a,float i,float t){
        float lane=mod(i,lanes),band=floor(i/lanes);
        float b=t*1.51+lane*(tau/lanes)+seed;
        float face=.82*sin(a*7.9-b*.51)+.38*cos(a*13.8+t*1.37);
        float phi=a*${t.id===134?"2.1":"8.8"}-b+face*.41;
        float curl=sin(phi+face*.48);
        float bunch=sin(3.1415926*a);
        float rad=(.48+1.12*bunch)*(.82+.21*sin(b+1.31))+band*.046;
        float ripple=sin(19.*a+.46*band-1.6*t)*chaos;
        float x=(a-.5)*11.8+.28*cos(phi)*bunch;
        float y=${[115,194,548].includes(t.id)?"1.36":"2.45"}+rad*curl+face*.53+.17*ripple+.055*band;
        float z=rad*cos(phi)+.61*sin(a*4.3-b)+ripple*.16;
        vec2 dir=length(breeze)>.1?normalize(breeze):vec2(1.,0.);
        vec2 XZ=mat2(dir.x,dir.y,-dir.y,dir.x)*vec2(x,z);
        return vec3(XZ.x,max(.13,y),XZ.y);
      }
      void main(){
        float i=float(gl_InstanceID),band=floor(i/lanes),n=fract(i*.618+seed);
        float time=tm*(.61+.083*length(breeze));
        float a=uv.x,p=tm/period;
        float flow=steady>.5?fract(.26*time+n*.46+seed):p*1.34-.18;
        float crest=abs(a-flow);
        if(steady>.5)crest=min(crest,1.-crest);
        float width=exp(-19.*crest*crest);
        vec3 h=streamline(a,i,time);
        vec4 v=modelViewMatrix*vec4(h,1.);
        vec2 tangent=(modelViewMatrix*vec4(streamline(a+.002,i,time)-h,0.)).xy;
        float radius=band<.5?.24+.25*width:.032+.047*n;
        v.xy+=normalize(vec2(-tangent.y,tangent.x)+vec2(.00001))*radius*position.y*2.;
        ribbon=vec3(a,position.y*2.,band);
        wet=pow(max(0.,sin(3.141593*a)),1.6)*(.25+.75*width);
        if(steady<.5)wet*=1.-smoothstep(.15,.43,crest);
        gl_Position=projectionMatrix*v;
      }`,fragmentShader:`
      varying vec3 ribbon;
      varying float wet;
      uniform vec3 lo,mid,hi;
      uniform float tm;
      void main(){
        float u=ribbon.x,v=ribbon.y;
        float h=abs(v+.068*sin(u*54.-4.*tm));
        float w=max(.025,.68*fwidth(v));
        float bound=1.-smoothstep(.71,1.,abs(v));
        float powder=exp(-4.3*h*h);
        float spine=.054/max(w,.054)*(1.-smoothstep(.0,.062+w,h));
        float thread=abs(v-.32*sin(u*12.7-tm*1.3));
        float edge=.024/max(w,.024)*(1.-smoothstep(.0,.034+w,thread));
        float light=powder*.125+spine*.92+edge*.49;
        if(ribbon.z>.5)light=(powder*.14+spine*.62)/(1.+.21*ribbon.z);
        vec3 c=mix(mix(lo,mid,.71),hi,smoothstep(.03,.61,light));
        gl_FragColor=vec4(c*1.4,min(1.,bound*light*wet));
        #include <colorspace_fragment>
      }`});o.instanceCount=a*Math.max(2,Math.round((t.density??1)*8));let f=new Nt.Mesh(o,l);f.name="Advected streamlines",f.frustumCulled=!1,f.renderOrder=5,s.add(f)}function ji(s,t){let e=d=>({value:d}),[a,o,l]=t.colors.map(d=>new Nt.Color(d)),f={tm:e(0),seed:e(t.seed%71*.031),chaos:e(t.turbulence??1),period:e(t.duration),steady:e(+t.loop),lo:e(a),mid:e(o),hi:e(l),breeze:e(new Nt.Vector2)};$l(s,t,f);let p=new Nt.InstancedBufferGeometry().copy(new Nt.PlaneGeometry(2,2));p.instanceCount=Math.max(16,Math.floor(870*(t.density??1)));let c=new Nt.Mesh(p,new Nt.ShaderMaterial({uniforms:f,blending:Nt.AdditiveBlending,transparent:!0,depthWrite:!1,vertexShader:`
      uniform float tm,seed,chaos,period,steady;
      uniform vec2 breeze;
      varying vec3 q;
      float rnd(float n){return fract(sin(mod(n*473.01,733.14))*9437.687);}
      void main(){
        float i=float(gl_InstanceID)+seed*31.,a=rnd(i),b=rnd(i+5.73),c=rnd(i+73.2);
        float t=tm*(.12+length(breeze)*.019);
        float u=steady>.5?fract(t*(1.+c)+a):tm/period*1.24-.24*a;
        float rad=(.11+2.01*b)*(.74+.26*sin(4.1*t+a*7.3));
        float phi=a*14.1+u*7.3-seed*2.7-t*1.91+b;
        vec2 dir=length(breeze)>.1?normalize(breeze):vec2(1.,0.);
        vec2 p=mat2(dir.x,dir.y,-dir.y,dir.x)*vec2((u-.5)*11.,rad*cos(phi));
        float y=2.38+rad*sin(phi)+.71*chaos*cos(phi*.43+b);
        vec4 v=modelViewMatrix*vec4(p.x,max(.07,y),p.y,1.);
        v.xy+=mat2(dir.x,-dir.y,dir.y,dir.x)*(position.xy*vec2(.035+.088*b,.022+.019*c));
        q=vec3(position.xy,(.25+.7*c)*smoothstep(0.,.26,u)*(1.-smoothstep(.69,1.,u)));
        gl_Position=projectionMatrix*v;
      }`,fragmentShader:`
      uniform vec3 mid,hi;
      varying vec3 q;
      void main(){
        float d=dot(q.xy,q.xy);
        gl_FragColor=vec4(mix(mid,hi,.57),exp(-5.3*d)*q.z);
        #include <colorspace_fragment>
      }`}));return c.name="Entrained grains",c.frustumCulled=!1,c.renderOrder=6,s.add(c),(d,n,h)=>{f.tm.value=d,f.breeze.value.set(n,h)}}import*as Pt from"three";function Co(s,t){let e=t.variant??t.id-2301,a=Math.floor(e/10),o=e%10,{sin:l,cos:f,hypot:p,min:c,max:d,abs:n,PI:h}=Math,w=h*2,G=j=>c(1,d(0,j)),M=t.seed>>>0,v=()=>(M=Math.imul(M,1664525)+1013904223>>>0)/4294967296,T=192;function m(){let j=new Float32Array(T*T).fill(-2),P=new Float32Array(T*T);function V(y,I,H,Q,ce,ge=1,we=!1){let Te=d(0,Math.floor((y+.5-.085)*T)),qe=c(T,Math.ceil((H+.5+.085)*T)),Pe=d(0,Math.floor((I+.5-.085)*T)),Ve=c(T,Math.ceil((Q+.5+.085)*T));for(let _e=Pe;_e<Ve;_e++)for(let We=Te;We<qe;We++){let ze=_e*T+We,ke=ce((We+.5)/T-.5,(_e+.5)/T-.5);we?j[ze]=c(j[ze],-ke):ke>j[ze]&&(j[ze]=ke,P[ze]=ge)}}function $(y,I,H,Q,ce=0,ge=1,we=!1){let Me=l(ce),Te=f(ce),qe=d(H,Q);V(y-qe,I-qe,y+qe,I+qe,(Pe,Ve)=>(Pe-=y,Ve-=I,(1-p((Pe*Te+Ve*Me)/H,(Ve*Te-Pe*Me)/Q))*c(H,Q)),ge,we)}function q(y,I,H,Q,ce,ge=ce,we=1,Me=!1){let Te=H-y,qe=Q-I,Pe=1/(Te*Te+qe*qe+1e-7),Ve=d(ce,ge);V(c(y,H)-Ve,c(I,Q)-Ve,d(y,H)+Ve,d(I,Q)+Ve,(_e,We)=>{let ze=G(((_e-y)*Te+(We-I)*qe)*Pe);return ce+(ge-ce)*ze-p(_e-y-ze*Te,We-I-ze*qe)},we,Me)}let L=(y,I,H,Q,ce=.009)=>q(y,I,H,Q,ce,ce,1,!0),le=(y,I,H=0,Q=.09,ce=.019)=>{q(y,I,y+H*.37,I+Q*.6,ce,ce*.64),q(y+H*.37,I+Q*.6,y+H,I+Q,ce*.64,.002)};function ee(y,I,H,Q,ce,ge,we=.74){for(let Me=0;Me<ge;Me++){let Te=Me/ge,qe=(Me+.92)/ge,Pe=ce*(1-(1-we)*Te),Ve=Pe/p(H-y,Q-I);q(y+(H-y)*(Te+Ve),I+(Q-I)*(Te+Ve),y+(H-y)*(qe-Ve),I+(Q-I)*(qe-Ve),Pe,Pe*.85)}}if(a===0||a===2)if($(-.014,.204,.204,.245,-.077),q(-.013,.185,.021,-.085,.186,.139),q(.023,-.247,.026,-.314,.134,.133),a){q(-.014,.258,-.08,.45,.171,.025);for(let y=0;y<6;y++){let I=.32-.085*y;L(-.22,I,0,I+.031,.009),L(0,I+.031,.23,I,.009)}for(let y of[-1,1]){for(let I=0;I<4;I++)$(y*.156,.285-I*.079,.015,.015,0,1,!0);L(.025,-.158,.02+y*.132,-.37,.014)}$(.02,-.308,.034,.034,0,1,!0)}else{for(let y of[-1,1]){for(let I=0;I<4;I++)L(-.01,.324-I*.096,y*.214,.404-I*.096,.014);L(.01+y*.091,-.064,.01+y*.142,.38,.012),L(.024,-.241,.026+y*.148,-.184,.011),L(.025,-.36,.026+y*.147,-.292,.011)}L(-.2,-.08,.18,-.116,.028);for(let y=0;y<7;y++)q(-.083+y*.035,-.391,0+y*.019-.04,-.432,.018,.011,.64)}else if(a===1){$(.017,-.283,.124,.163,.03),$(.092,-.088,.077,.219,.16,.92),$(-.012,.12,.213,.127,-.25),$(-.12,.071,.087,.1,-.28);let y=[[-.158,.339,.068,.096],[-.045,.35,.043,.071],[.048,.322,.042,.062],[.13,.278,.037,.054],[.196,.223,.032,.046]];for(let[I,H,Q,ce]of y)$(I,H,Q,ce,.21-I*.98);L(.024,-.215,.13,-.166,.007)}else if(a===3){$(.015,-.358,.093,.083,.05),$(.022,-.221,.067,.053,.17),$(-.064,-.212,.037,.059,.18);for(let y=0;y<5;y++){let I=y*.085-.168,H=.16-.018*y+.035*l(y*.88);q(I*.72,-.16,I,H-.057,.023,.011,.8),$(I,H,.031,.035),ee(I,H+.046,I+.028*y-.053,H+.286-y*.023,.025-y*.002,3)}}else if(a===4){for(let y=0;y<29;y++){let I=h*y/28;$(.315*f(I),.34*l(I)+.045,.064,.065)}for(let y of[-1,1]){q(y*.314,.051,y*.243,-.299,.065,.057),q(y*.249,-.314,y*.184,-.326,.056,.046);for(let I=0;I<3;I++)$(y*(.295-I*.018),-.045-.089*I,.018,.025,0,1,!0);for(let I=0;I<3;I++){let H=.34+I*.389;$(.309*y*f(H),.344*l(H)+.045,.018,.023,y*H,1,!0)}}q(-.084,.405,.084,.405,.024,.024)}else if(a===5){$(0,.01,.341,.387),$(0,-.041,.277,.356,0,1,!0),$(0,.057,.257,.244,0,.42);for(let y of[-1,1])q(.136*y,-.312,.005*y,.127,.072,.032,.92),$(.23*y,-.26,.072,.111,y*.32),L(.195*y,-.38,.075*y,.152,.022);L(.001,-.335,0,-.143,.016)}else if(a===6||a===7||a===15){let y=a===6,I=a===15;for(let H of[-1,1])$(.157*H,-.043,y?.119:.139,y?.211:.245,-H*.1),q(H*.145,-.028,H*(I?.202:.066),y?.353:I?.414:.24,y?.12:.144,I?.01:y?.017:.071),$(.23*H,-.358,y?.033:.076,y?.056:.059,-H*.53),I&&(le(.239*H,.041,H*.133,.211,.061),L(.158*H,-.312,.094*H,.176,.015),L(.106*H,-.041,.285*H,.075,.016))}else if(a===8||a===9){let y=a===8;$(0,-.119,y?.167:.203,y?.104:.139),$(0,-.062,.105,.09);for(let I of[-1,1])$(.109*I,-.212,y?.076:.098,.098,I*.23),y||$(0,-.207,.069,.112),$(.216*I,.055,y?.075:.097,y?.125:.099,-I*.42),$(.084*I,.192+(y?0:I*.018),.076,y?.133:.113,-I*.189),y&&(le(.093*I,.335,.021*I,.094,.021),le(.252*I,.183,.026*I,.085,.019))}else if(a===10){$(.003,-.265,.184,.146),$(.021,-.117,.277,.126,.005);for(let y=-2;y<=2;y++){let I=.141*y,H=.138-.021*y*y+.014*y;$(I,H,.065,.084,-.15*y),le(I+.011*y,H+.111,.013*y,.136,.024)}L(-.18,-.21,.213,-.214,.009)}else if(a===11){$(0,-.195,.089,.224),$(0,.038,.137,.137);for(let y=-1;y<3;y++)$((y-.5)*.084,.294-n(y-.5)*.071,.035,.086,-y*.211);$(.138,-.095,.021,.065,.33,.51)}else if(a===12||a===13||a===14){let y=a===13,I=a===14;if($(0,-.122,.064,.057),I){for(let Q=-10;Q<=10;Q++)q(0,-.159,.034*Q,.312-.122*l(h*Math.abs(Q*.1))-.071*n(Q*.1),.061,.026,.55);$(0,-.205,.038,.052,0,.95)}let H=I?[.343,.428,.343]:[.304,.375,.264];for(let Q=-1;Q<=1;Q++){let ce=Q*(y?.311:.332),ge=H[Q+1]-(y?.088:0);I?q(0,-.152,ce,ge,.018,.013):ee(0,-.118,ce,ge,y?.052:.025,3),I||le(ce,ge+.021,-.047*Q,y?.142:.058,y?.041:.013)}y?(q(0,-.134,-.198,-.268,.065,.051),le(-.198,-.287,.048,-.141,.036)):q(0,-.14,-.069,I?-.311:-.419,.027,.009)}else if(a===16||a===18){let y=a===16;$(0,-.115,.209,.168),$(.04,-.282,.103,.124);for(let I=-1;I<=1;I++){let H=I*(y?.284:.255),Q=.26-n(I)*.089;ee(I*.04,-.087,H,Q,y?.075:.051,2,.75),le(H+.011*I,Q+.007,-I*.021,y?.187:.125,y?.056:.03)}for(let I=0;I<4;I++)L(-.212,-.27+I*.076,0,-.21+I*.076,.009),L(.212,-.27+I*.076,0,-.21+I*.076,.009);y||(q(.169,-.15,.297,-.21,.066,.032),le(.31,-.207,.103,-.154,.035),q(-.051,-.23,-.112,-.459,.034,.005))}else if(a===17){$(.012,-.219,.189,.191,.11),$(0,-.015,.266,.17,-.064);for(let y=-1;y<=1;y++){let I=.196*y,H=.297-.041*y*y-.022*y;$(I,H,.086,.117-y*.013,-.27*y)}L(.033,.035,-.2,-.082,.013),L(.024,-.13,.207,-.039,.016)}else{$(0,-.066,.084,.103,.17);for(let y=-2;y<=2;y++){let I=.81*y,H=.346-.029*n(y),Q=Math.sin(I)*H,ce=Math.cos(I)*H-.036,ge=Q+.065*l(I+.35),we=ce+.069*f(I+.35);q(0,-.059,Q,ce,.032,.017,.83),q(Q,ce,ge,we,.017,.012),$(ge,we,.036,.038)}q(0,-.097,.094,-.328,.071,.034,.67)}let ne=new Uint8Array(T*T*4),ue=[],fe=[];for(let y=0;y<T*T;y++){let I=j[y],H=(y%T+.5)/T-.5,Q=(Math.floor(y/T)+.5)/T-.5,ce=j[y+1]-j[y-1],ge=j[y+T]-j[y-T],we=p(ce,ge)+1e-4;ne[4*y]=Math.round(255*G(.5+I*5.8)),ne[4*y+1]=Math.round(255*P[y]),ne[4*y+2]=Math.round(255*(.5+.5*ce/we)),ne[4*y+3]=Math.round(255*(.5+.5*ge/we)),I>0&&I<.005&&ue.push([H,Q]),I>.003&&fe.push([H,Q])}return{bytes:ne,edge:ue,core:fe}}let A=Co.masks??=new Map;A.has(a)||A.set(a,m());let{bytes:S,edge:k,core:u}=A.get(a),x=new Pt.DataTexture(S,T,T,Pt.RGBAFormat);x.minFilter=x.magFilter=Pt.LinearFilter,x.needsUpdate=!0;let b=a>=4&&a<=11||a===16||a===18||a===19,F=a===11,z=d(.07,t.density??1),O=["cinematic","natural","stylized","toon"].indexOf(t.style),ie=[.92,.91,.94,.93,.97,.99,.89,.92,.95,.93,1.02,.85,.82,1,.84,1,1.03,1.05,.95,.87][a],ae=[.256,.239,.278,.219,.344,.332,.297,.317,.318,.293,.375,.182,.199,.31,.265,.334,.38,.35,.355,.318][a],N=t.quality==="eco"?1:[56,40,22,1][t.lod]??32,W=new Pt.InstancedBufferGeometry().copy(new Pt.PlaneGeometry(1,1,N,N)),U=j=>({value:j}),E={maskMap:U(x),clock:U(0),running:U(t.loop?1:0),duration:U(t.duration||4),wind:U(new Pt.Vector2),chaos:U(t.turbulence??1),c0:U(new Pt.Color(t.colors[0])),c1:U(new Pt.Color(t.colors[1])),c2:U(new Pt.Color(t.colors[2]))},oe=[],X=[];for(let j=0;j<8;j++){let P=j%2===0?-1:1,V=b&&j%4<2,$=(v()-.5)*.084,q=F?1.86-Math.floor(j/2)*1.25+.17*P:2.04-j*.58,L=ie*(V?F?.65:.86:1)*(.974+.055*v()),le=-q*.31+P*(ae+(F?.009:b?.05:.028)*l(j*1.6)+$)+.19*l(j*.78),ee=P*(.08+$+(a===19?.74:a===14?.27:a===18?.18:0))+.34+.15*f(j*.77);oe.push(le,q,ee,L),X.push(F?Math.floor(j/2)*2+j%2*.186:j+$,v()*97,P,j)}let R=(j,P,V)=>j.setAttribute(P,new Pt.InstancedBufferAttribute(new Float32Array(V),4));R(W,"stamp",oe),R(W,"phase",X),W.instanceCount=8;let Z=`
    uniform sampler2D maskMap;
    uniform vec3 c0,c1,c2; uniform vec2 wind;
    uniform float clock,chaos,running,duration;
    const float ground=${o.toFixed(1)};
    const float look=${O.toFixed(1)};
    const float tau=6.28318530718;
    float sat(float a){return clamp(a,0.,1.);}
    mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
    float hash(vec2 p){
      vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
      v+=dot(v,v.yzx+33.33);
      return fract((v.x+v.y)*v.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),q.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),q.x),q.y);
    }
    float field(vec2 p){
      float a=noise(p)*.54+.28*noise(p*2.14);
      return a+${t.lod>=2?".09":".13*noise(p*4.9)+.05*noise(p*10.4)"};
    }
    float life(float age){
      return smoothstep(.0,.064,age)*(1.-smoothstep(.59,1.,age));
    }
    const bool hot=ground==0.;
    const bool dirt=ground==1.||ground==9.;
    const bool frost=ground==2.;
    const bool water=ground==3.;
    const bool rune=ground==4.;
    const bool poison=ground==5.;
    const bool blood=ground==6.;
    const bool shadow=ground==7.;
    const bool moss=ground==8.;
    const bool magic=hot||rune||poison||shadow;
    const bool toon=look==3.;
    const bool stylized=look==2.;
    const bool cinema=look==0.;
    vec3 grade(vec3 col){
      if(toon)return floor(sat(dot(col,vec3(.27,.65,.08)))*3.+.5)/3.*col*.6+floor(col*5.+.6)*.17;
      if(stylized)return col*1.13;
      if(cinema)return col;
      return col*.81+.055*dot(col,vec3(.29,.64,.07));
    }
  `,D=Z+`
    attribute vec4 stamp,phase;
    float ageAt(){
      float units=running>.5?8.:12.75;
      float dt=clock/duration-phase.x/units;
      if(running>.5)dt=fract(dt);
      return dt*units/(running>.5?7.46:5.67);
    }
    vec3 local(vec2 p,float h){
      p.x*=phase.z;
      vec2 offset=rot(stamp.z)*vec2(p.x,-p.y)*stamp.w;
      return vec3(stamp.x+offset.x,h,stamp.y+offset.y);
    }
  `;function _(j,P,V,$){let q=new Pt.ShaderMaterial({uniforms:E,transparent:!0,depthWrite:!1,side:Pt.DoubleSide,vertexShader:D+P,fragmentShader:Z+V,forceSinglePass:!0}),L=new Pt.Mesh(j,q);L.name="Tracks \xB7 "+($===4?"imprint":"debris"),L.renderOrder=$,L.frustumCulled=!1,s.add(L)}_(W,`
    varying vec2 uv0;varying vec3 info;
    void main(){
      float age=ageAt();
      uv0=position.xy*1.93;
      info=vec3(age,phase.y,phase.z);
      float press=.942+.058*smoothstep(0.,.062,age);
      float depth=.031+.0005*phase.w;
      ${N>1?`
      float footprint=texture2D(maskMap,uv0+.5).r-.5;
      float pressure=life(age)*(1.-smoothstep(.42,.54,max(abs(uv0.x),abs(uv0.y))));
      float wall=exp(-abs(footprint+.13)*8.6);
      float trench=smoothstep(.0,.21,footprint);
      depth+=pressure*((dirt||frost?.043:.023)*wall-.021*trench);
      `:""}
      vec3 p=local(uv0*press,depth);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }
  `,`
    varying vec2 uv0;varying vec3 info;
    void main(){
      float age=info.x,seed=info.y;
      if(age<=.0||age>=1.)discard;
      vec2 p=uv0;
      float grain=noise(p*159.+seed);
      float matter=field(p*9.41+seed);
      float crag=field(p*34.-seed);
      float erosion=smoothstep(.57,1.,age);
      float r=length(p);
      float phi=atan(p.y,p.x+.00001);
      vec2 uv=p+.5;
      float driftScale=magic?.011:.003;
      uv+=vec2(matter-.5,crag-.5)*driftScale*(toon?.14:1.);
      uv+=erosion*(matter-.5)*wind*.027*chaos;
      vec4 mask=texture2D(maskMap,uv);
      float d=(mask.r-.5)/5.8;
      float margin=.5-max(abs(uv.x-.5),abs(uv.y-.5));
      d=min(d,margin);
      d+=(crag-.5)*(toon?.002:.014)+(grain-.5)*(dirt?.008:.003);
      d+=erosion*(matter-.59)*.095;
      float width=clamp(.65*fwidth(d),.002,.012);
      float contact=smoothstep(-width,width,d);
      float outline=1.-smoothstep(.002,.012+width,abs(d));
      float side=1.-smoothstep(.003,.026+width,abs(d));
      float pocket=smoothstep(-.002,.019,d);
      float radial=1.-smoothstep(.39,.66,r);
      float groupMask=smoothstep(.21,.61,matter)*radial;
      float shine=dot((mask.ba-.5)*2.,vec2(-.52*info.z,.85));
      float spec=pow(max(0.,shine),4.);
      float pressure=mask.g;
      // Pressure rolls from heel to toe, then disappears in soft patches.
      float gate=smoothstep(.0,.069,age+.068*p.y+.018*(matter-.5));
      float ttl=smoothstep(.0,.036,age)*(1.-smoothstep(.74,1.,age));
      float residue=smoothstep(.03,.16,age)*(1.-smoothstep(.51,.89,age));
      float wave=1.-exp(-age*8.);
      float ringDistance=r-.23-wave*.61;
      float flicker=field(p*8.6+vec2(.17*clock,seed-1.6*clock));
      float soft=exp(-abs(d)*46.)*radial;
      float crack=1.-smoothstep(.012,.065,abs(crag-.48));
      float grit=sat(grain*.46+matter*.59+crag*.25-.16);
      vec3 tint=mix(c0,c1,sat(.34+.57*grit+.18*shine));
      vec3 col=tint;
      float alpha=contact*gate;
      if(hot||rune||poison){
        float ember=sat(.97-age*.86+(.81*(flicker-.5))+.18*(crag-.5));
        float taper=mix(.72,1.22,pressure)*gate;
        col=mix(c0*.36,c1,.23+ember*.75);
        float coreDepth=smoothstep(.0,.023,d);
        float coal=crack*pow(max(.0,grit),2.3);
        float recess=1.-coreDepth;
        col=mix(col,c0*.26,coreDepth*(.53+.27*crag));
        col+=c2*(outline*.82+coal*.56+.072*pocket)*pow(ember,2.)*.93;
        col+=c1*pow(ember,1.72)*(cinema?.81:.59)*taper*(.17+.54*recess+.36*coal);
        if(poison){
          float bubble=noise(floor(p*13.)+seed);
          float pad=length(fract(p*13.)-.5);
          float wavelet=1.-smoothstep(.015,.07,abs(pad-.31));
          col*=.51+.24*crag;
          col+=c2*.93*wavelet*step(.45,bubble)*pocket;
        }
        col*=.31+.69*taper;
        float halo=(.62*soft+.11*groupMask)*ember;
        alpha=sat(max(alpha,.9*outline)+halo);
        col=mix(c1*(.19+.45*ember),col,sat(contact+side));
        if(rune){
          float runepos=phi/tau*24.+clock*.34+seed;
          vec2 letter=vec2(fract(runepos)-.5,(r-.507)*7.);
          float glyph=abs(abs(letter.x)+abs(letter.y)-.276);
          float mark=(1.-smoothstep(.017,.056,glyph))*step(.38,hash(vec2(floor(runepos),seed)));
          mark+=.31*(1.-smoothstep(.001,.008,abs(r-.567)));
          col+=c2*mark*1.85;alpha=max(alpha,mark*residue);
        }
      }else if(dirt||frost){
        float wall=sat(.44+.51*shine+grit*.28);
        float highlight=side*(wall*.61+spec*.45);
        float cavity=pressure*mix(.86,.61,grit);
        col=mix(c1*(.63+.72*grit),c0,sat(cavity*pocket+.29));
        col=mix(col,c2*(.49+.72*grain),highlight);
        if(frost){
          float spark=smoothstep(.92,.99,grain)*pow(sat(matter+.044),2.);
          col+=c2*(.034+.093*grit+spark*1.37);
          col*=.84-.26*pocket;
        }
        if(ground==9.)col+=c1*(.17+.28*grain);
        alpha=max(alpha,.95*side+.43*groupMask);
        alpha+=.42*outline;
      }else if(water||blood){
        float splash=abs(ringDistance+.009*(matter-.5));
        float ripples=sat(.72*(1.-smoothstep(.001,.017,splash))+.43*(1.-smoothstep(.003,.013,abs(splash-.052))));
        ripples*=1.-smoothstep(.09,.49,age);
        float wet=sat(.35+.38*crag+.2*grain+.27*shine);
        col=mix(c0,c1,wet)*(.57+.36*pressure);
        col+=c2*(.8*side*spec+.37*outline+.62*pow(crag,6.));
        if(water){
          col+=c2*(.44*outline+1.54*ripples+.18*grit);
          alpha+=ripples+.17*groupMask+.36*outline;
        }else{
          float spatter=smoothstep(.73,.85,grain)*smoothstep(.4,.69,matter)*radial;
          alpha+=.33*soft+spatter;
          col=mix(c0,c1,.33+wet*.71)+c2*(.64*side*spec+.19*pow(grit,4.));
        }
      }else if(shadow){
        float vapour=field(p*6.+4.*flicker+vec2(clock*.36,-clock*.93));
        col=mix(c0*.13,c1,.28*crag)+c2*side*(.28+vapour*.89);
        alpha+=.92*soft+.81*radial*smoothstep(.27,.72,vapour);
      }else{
        float veins=sin((p.x-.58*abs(p.y))*87.+matter*10.)*.5+.5;
        float bloom=smoothstep(.04,.44,age);
        col=mix(c0,c1,sat(grit+.25*bloom));
        col+=c2*(.49*side*spec+.23*veins+.86*step(.78,grain)*step(.42,matter))*bloom;
        alpha+=.84*soft+.54*groupMask*bloom;
      }
      if(toon){
        float rim=(1.-smoothstep(.01,.017,abs(d)))*(1.-contact);
        col=mix(col,c0*.26,rim);
        alpha=max(alpha,rim);
      }
      if(stylized)col+=outline*c2*.28;
      if(!toon){
        float bevel=side*pressure*residue;
        vec2 key=vec2(-.023*info.z,.032);
        float wallDepth=texture2D(maskMap,uv+key).r;
        float occlusion=(1.-smoothstep(.41,.53,wallDepth))*pocket;
        col*=1.-.49*occlusion*gate;
        col+=c2*pow(max(0.,shine),7.)*side*residue*(.11+.17*grit);
        if(hot||rune||frost)col*=.76+.11*pressure;
        if(!water&&!blood){
          float front=age-.69+.064*p.y+.088*(matter-.5);
          float dissolve=exp(-abs(front)*35.);
          col+=c1*dissolve*outline*(.31+grit*.52);
        }
        col*=1.-.24*bevel*sat(-shine);
        col+=c2*bevel*sat(shine)*(.19+.28*grain);
        if(magic){
          float front=age+.068*p.y+.018*(matter-.5);
          float sear=1.-smoothstep(.0,.031,abs(front-.064));
          col+=c2*sear*(.39*outline+.14*contact);
        }
      }
      alpha*=ttl*gate*(1.-smoothstep(.77,.96,r));
      alpha*=1.-smoothstep(.25,.68,erosion*(1.16-crag));
      if(alpha<.002)discard;
      gl_FragColor=vec4(grade(col),sat(alpha));
      #include <colorspace_fragment>
    }
  `,4);let B=new Pt.InstancedBufferGeometry().copy(new Pt.PlaneGeometry(1,1)),i=Math.max(16,Math.round((t.quality==="eco"?65:127)*z)),r=[],C=[],g=[],Y=[];for(let j=0;j<8;j++)for(let P=0;P<i;P++){let V=P%3===0?u:k,$=V[Math.floor(v()*V.length)];r.push(...oe.slice(j*4,j*4+4)),C.push(...X.slice(j*4,j*4+4)),g.push($[0],$[1],v(),v()),Y.push(v(),v(),v(),P/i)}return R(B,"stamp",r),R(B,"phase",C),R(B,"origin",g),R(B,"jitter",Y),B.instanceCount=i*8,_(B,`
    attribute vec4 origin,jitter;
    varying vec2 q;
    varying vec4 info;
    void main(){
      float age=ageAt();
      float a=origin.z,b=origin.w,c=jitter.x,d=jitter.y,e=jitter.z;
      float type=jitter.w<.15?1.:jitter.w<.37?2.:0.;
      float lag=type==1.?.016+b*.21:type==2.?.55+b*.15:.046*b;
      float span=type==1.?.39+.17*c:type==2.?.26+.054*d:.16+c*.15;
      float f=(age-lag)/span;
      q=position.xy*2.;
      info=vec4(f,type,e,c);
      if(f<=.0||f>=1.||age>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec2 dir=normalize(origin.xy+vec2(c-.5,d-.5)*.49);
      float lift=4.*f*(1.-f);
      vec2 shift=dir*(.12+.55*e)*f;
      float h=.052+lift*(.08+d*.39);
      vec2 size=vec2(.007+.029*pow(a,2.));
      float angle=e*13.+f*5.;
      vec2 drift=wind*.05*f*f;
      if(type==1.){
        h=.068+(magic?.17+f*.79:.11+lift*.17)*(.41+.71*d);
        shift*=.55;
        drift*=3.4;
        size=vec2(.068+.22*f)*(.81+.45*e);
      }else if(type==2.){
        h=.059+f*(.17+.55*d);
        shift*=.28;
        size=vec2(.006+.017*a);
        drift*=2.6;
      }else if(magic){
        h=.041+f*(.14+.94*d);
        shift*=.58;
        size=vec2(.006+.013*a,.014+.043*a);
        angle=.56*sin(c*53.)+.2*wind.x;
      }else if(water||blood){
        size=vec2(.008+.016*a,.013+.032*a);
        angle=-dir.x*(1.-2.*f);
      }else if(moss){
        h=.064+.171*lift;
        shift*=.11;
        size=vec2(.013+.022*a,.043+.091*a)*lift;
        angle=dir.x*.84;
      }
      vec3 p=local(origin.xy+shift,h);
      p.xz+=drift+f*vec2(sin(clock*4.12+e*47.),cos(clock*3.1+a*92.))*.033*chaos;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      mv.xy+=rot(angle)*(q*size)*length(modelViewMatrix[0].xyz);
      gl_Position=projectionMatrix*mv;
    }`,`
    varying vec2 q;
    varying vec4 info;
    void main(){
      float age=info.x,kind=info.y,d=info.z,c=info.w;
      float fade=life(age);
      float radius=length(q);
      vec3 col=mix(c1,c2,d);
      float alpha=fade;
      if(kind>.5&&kind<1.5){
        float fog=field(q*1.72+vec2(d*56.,-clock*.41));
        alpha*=sat(1.-radius+(fog-.52)*.64)*smoothstep(.26,.64,fog)*.47;
        col=mix(c0,c1,.33+fog*.46);
        if(hot)col=mix(vec3(.045,.037,.033),c1*.83,(1.-age)*.71);
        if(water||blood)alpha*=.33;
        if(frost)col=c2;
        if(shadow)col=c0*.22;
      }else if(magic||kind>1.5){
        float star=abs(q.x*q.y)*38.+radius;
        if(toon||rune)radius=min(radius,star*.45);
        alpha*=exp(-radius*radius*3.);
        col=mix(c1,c2,sat(.47+d-age*.76))*(magic?2.45:.9);
        if(shadow)col=mix(c0,c2,d*d)*1.3;
      }else if(frost||water||blood){
        float bead=length(q-vec2(0.,clamp(q.y,-.32,.19)))-.59-.19*q.y;
        if(frost)bead=abs(q.x)+abs(q.y)*.65-.69;
        float aa=max(.041,.61*fwidth(bead));
        alpha*=1.-smoothstep(-aa,aa,bead);
        col+=c2*(pow(max(0.,1.-length(q-vec2(-.26,.33))),4.)+.4*exp(-9.*abs(bead+.11)));
      }else if(moss){
        alpha*=1.-smoothstep(.76,.97,abs(q.x)+q.y*q.y);
        col=mix(c0,c1,q.y*.44+.54);
        if(c>.89)col=c2;
      }else{
        float rock=max(abs(q.x+.34*q.y),abs(q.y-.31*q.x));
        alpha*=1.-smoothstep(.72,.92,rock);
        col=mix(c0,c1,.33+.5*d+.18*q.y);
      }
      if(alpha<.002)discard;
      gl_FragColor=vec4(grade(col),sat(alpha));
      #include <colorspace_fragment>
    }`,8),(j,P=0,V=0)=>{E.clock.value=j,E.wind.value.set(P,V)}}import*as Ba from"three";import*as ht from"three";function Ll(){let s=new Uint8Array(65536),t=71791,e=()=>(t=Math.imul(t,1664525)+1013904223|0)>>>24;for(let o=0;o<s.length;o+=4)s[o]=e(),s[o+1]=e();for(let o=0;o<128;o++)for(let l=0;l<128;l++){let f=4*(l+o*128),p=4*((l+17&127)+(o+43&127)*128);s[f+2]=s[p],s[f+3]=s[p+1]}let a=new ht.DataTexture(s,128,128,ht.RGBAFormat);return a.magFilter=a.minFilter=ht.LinearFilter,a.wrapS=a.wrapT=ht.RepeatWrapping,a.needsUpdate=!0,a}var Bi=`
  uniform float seconds,phase,jitter,swirl,mode,look,fade,flash,front,cycle;
  uniform vec3 ash,fire,core;
  uniform vec2 gust;
  uniform vec4 body;
  const float TAU=6.28318530718;
  float sat(float a){return clamp(a,0.,1.);}
  float sq(float x){return x*x;}
  vec2 polar(float a){return vec2(cos(a),sin(a));}
  mat2 spin(float a){vec2 h=polar(a);return mat2(h.x,h.y,-h.y,h.x);}
`,_l=`
  uniform sampler2D kilnField;
  vec2 flow(vec3 p){
    vec3 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    vec4 pair=textureLod(kilnField,(i.xy+f.xy+i.z*vec2(17.,43.)+.5)/128.,0.);
    return mix(pair.rg,pair.ba,f.z);
  }
  vec3 tone(vec3 c){
    if(look==1.)return .81*c;
    if(look==2.)return 1.09*c;
    if(look==3.)return .034+floor(6.*c+.28)/6.;
    return c;
  }
`;function $i(s,t){let e=Math.max(s.quality==="eco"?2:0,Math.min(3,s.lod|0)),[a,o,l]=s.colors.map(w=>new ht.Color(w)),f=s.seed??s.id,p=w=>({value:w}),c={seconds:p(0),phase:p(0),cycle:p(0),kilnField:p(Ll()),ash:p(a),fire:p(o),core:p(l),swirl:p(s.turbulence??1),mode:p(t),look:p({natural:1,stylized:2,toon:3}[s.style]||0),jitter:p(f%121*.813),gust:p(new ht.Vector2),body:p(new ht.Vector4),fade:p(1),flash:p(0),front:p(0)};function d(w,G,M,v,T,m={}){let A=new ht.ShaderMaterial({uniforms:{...c,...m.uniforms},transparent:!0,depthWrite:!1,blending:m.add?ht.AdditiveBlending:ht.NormalBlending,side:m.two?ht.DoubleSide:ht.FrontSide,forceSinglePass:!0,vertexShader:Bi+v[0],fragmentShader:Bi+_l+v[1].replace("FINISH",`
#include <colorspace_fragment>
`)}),S=new ht.Mesh(M,A);return S.name="Kiln / "+G,S.renderOrder=T,S.frustumCulled=!1,w.add(S),S}function n(w,G=1,M=1){let v=new ht.InstancedBufferGeometry().copy(new ht.PlaneGeometry(2,2,G,M)),T=new Float32Array(w*4),m=f^Math.imul(w,317);for(let A=0;A<T.length;A++)T[A]=(m=Math.imul(m,1664525)+1013904223>>>0)/4294967296;return v.setAttribute("lot",new ht.InstancedBufferAttribute(T,4)),v.instanceCount=w,v}function h(w,G=0,M=0){let v=w/s.duration;c.phase.value=s.loop?v%1:v,c.cycle.value=Math.cos(2*Math.PI*v),c.seconds.value=w;let T=Math.hypot(G,M);if(c.gust.value.set(G,M).multiplyScalar(1/(2.4+.62*T)),s.contacts?.length&&s.cine){let m=w-s.cine.hit*s.duration,A=w-s.cine.wave*s.duration;c.flash.value=m<0?0:Math.exp(-m*4.4),c.front.value=A<0?0:Math.min(1,A*.95)}return c.phase.value}return{uniforms:c,update:h,layer:d,copies:n,lod:e,variant:t,density:s.density??1}}var Li=[`
  varying vec2 uv0;
  void main(){
    uv0=position.xy;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,.018,position.y,1.);
  }
`,`
  varying vec2 uv0;
  void main(){
    float t=seconds;
    vec2 p=uv0;
    vec2 coarse=flow(vec3(p*5.,jitter));
    vec2 fine=flow(vec3(p*19.+coarse*2.7,jitter+3.));
    vec2 hot=flow(vec3(p*8.+coarse*1.6,jitter+.68*t));
    float l=length(p);
    float r=l+.098*(coarse.x-.5)+.055*(fine.y-.5);
    float rim=mode==0.?.415:mode==9.?.53:mode==11.?phase*.81:mode==3.?.28:.12;
    if(mode==8.)r=length(vec2(max(0.,abs(p.x)-.51),p.y*.59))+.09*(fine.x-.5);
    if(mode==10.)r=length(vec2(abs(p.x)-.47,p.y*.67))+.08*(fine.y-.5);
    float u=abs(r-rim);
    float cracks=1.-smoothstep(.002,.047,abs(fine.x+.19*coarse.x-.58));
    float fireline=exp2(-34.*u)*(hot.y+.17)+.18*exp2(-8.*u);
    float scorch=(1.-smoothstep(.19,.88,r))*(.36+.55*fine.y);
    float blast=exp2(-67.*abs(l-.22-.69*front))*(1.-front)*smoothstep(0.,.04,front);
    float mul=mode==1.||mode==2.||mode==4.||mode==5.?.26:1.;
    float glow=fireline*(.38+.96*hot.x+1.6*cracks)*mul;
    vec3 c=vec3(.008,.003,.004)+.19*ash*scorch+glow*mix(ash,fire,.48)+blast*(core+fire);
    c+=flash*fire*(1.-smoothstep(0.,.7,r));
    float alpha=sat(.84*scorch+1.42*glow+blast+.19*flash)*(1.-smoothstep(.79,.982,l))*fade;
    gl_FragColor=vec4(tone(c),alpha);
    FINISH
  }
`],_i=[`
  attribute vec4 lot;
  varying vec2 pixel;
  varying vec2 attenuation;
  void main(){
    float age=fract(lot.x+seconds*(.31+.52*lot.y));
    float turn=TAU*lot.z+2.7*age;
    vec2 d=polar(turn);
    float strength=mode==0.?.56:mode<6.?.68:.88;
    float height=(.65+4.9*lot.w*lot.w)*age;
    vec2 foot=d*(.37+(1.-lot.w)*1.62);
    if(mode==0.){
      foot=d*(2.08+lot.y*1.19*age);
      height=(.34+2.27*lot.w*lot.w)*sin(age*3.141593);
    }
    if(mode==7.)foot=d*(.64+.47*age);
    if(mode==8.)foot.x=7.1*(lot.z-.5);
    if(mode==9.)foot=d*2.4;
    if(mode==10.)foot=vec2(sign(lot.z-.5)*1.78*(1.-age),lot.y-.5);
    if(mode==11.){
      foot=d*(phase*4.05+.24*lot.y);
      height*=.57;
    }
    vec2 wind=gust*age*age*1.71;
    vec3 p=vec3(foot.x+wind.x,height+.043,foot.y+wind.y);
    vec3 tangent=vec3(.18*d.x+gust.x,.63,.18*d.y+gust.y);
    if(mode<6.&&mode>0.){
      vec3 axis=normalize(vec3(d.x,lot.y*2.-1.,d.y));
      if(mode==5.)axis=vec3(d.x,lot.y*.15-.07,d.y);
      float radius=(mode==5.?1.11+.77*lot.x:1.04+.48*age)*body.w;
      p=body.xyz+radius*axis;
      tangent=vec3(-d.y,.14,d.x);
      if(mode==5.)p.xy=body.xy+spin(.25+.16*cycle)*(p.xy-body.xy);
      if(mode==3.&&phase>.64){
        float ageOut=(phase-.64)*2.8;
        p=vec3(d.x,.0,d.y)*ageOut*(2.6+lot.z*3.1);
        p.y=.11+5.23*lot.y*sin(ageOut*3.14);
        tangent=vec3(d.x,cos(3.14*ageOut),d.y);
      }
    }
    float impulse=flash*lot.y;
    p.xz+=d*impulse;
    p.y+=impulse*lot.w;
    vec4 center=modelViewMatrix*vec4(p,1.);
    vec2 dir=normalize((modelViewMatrix*vec4(tangent,0.)).xy+.00001);
    float size=(.016+.037*pow(lot.w,5.))*(1.+impulse);
    vec2 offset=position.xy*vec2(size,size*(1.5+3.1*lot.y));
    center.xy+=(dir*offset.y+vec2(dir.y,-dir.x)*offset.x)*length(modelViewMatrix[0].xyz);
    gl_Position=projectionMatrix*center;
    pixel=position.xy;
    attenuation=vec2(fade*strength*sin(3.141593*age)*(.66+.34*sin(19.*seconds+turn)),lot.y);
  }
`,`
  varying vec2 pixel;
  varying vec2 attenuation;
  void main(){
    float r=dot(pixel,pixel);
    float halo=exp2(-7.*r),bead=exp2(-32.*r);
    gl_FragColor=vec4((fire*3.1+core*(bead+.1)*2.1)*(.45+attenuation.y),attenuation.x*(.52*halo+bead));
    FINISH
  }
`];import*as po from"three";var Dl=[`
  attribute vec4 grain;
  varying vec3 pos,N;
  varying float temp;
  void main(){
    float i=grain.x;
    vec2 dir=polar(2.39996323*i);
    float size=.062+.24*grain.z*grain.z;
    float radial=1.69*sqrt(grain.w);
    if(mode==0.){
      radial=1.52+1.79*grain.w*grain.w;
      size*=.64;
    }
    vec3 n=normalize(position);
    float shape=.85+.14*sin(23.*n.x+17.*n.z+11.*n.y+i);
    vec3 v=n*size*shape*vec3(1.,.68,.74);
    v.xz=spin(15.71*grain.y)*v.xz;
    pos=vec3(dir.x*radial,.017+.34*size,dir.y*radial)+v;
    if(mode==0.){
      float a=fract(.77*seconds+grain.z);
      pos.y+=(.095+1.01*grain.y)*sin(3.141593*a)*step(.71,grain.w);
    }
    N=n;
    N.xz=spin(15.71*grain.y)*N.xz;
    temp=.57+.49*grain.y-.24*grain.w;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
  }
`,`
  varying vec3 pos,N;
  varying float temp;
  void main(){
    vec2 a=flow(pos*8.46);
    vec2 b=flow(pos*23.1+1.91*a.x);
    float chill=1.-sat(dot(normalize(N),normalize(vec3(-pos.x,.86,-pos.z))));
    float coal=sat(temp+.58*a.y+.27*b.x-.53*chill+.048*sin(seconds*4.74+pos.x*4.31));
    float vein=1.-smoothstep(.003,.084,abs(a.x+.29*b.y-.63));
    vec3 stone=vec3(.054,.055,.061)*(.51+.57*b.x)*(.75+.53*N.y);
    vec3 c=stone+ash*(.028+.17*coal)+fire*(.057+1.92*vein)*sq(coal);
    c+=mix(fire,core,.41)*sq(smoothstep(.71,1.,coal))*(.21+2.21*vein);
    gl_FragColor=vec4(c,fade);
    FINISH
  }
`];function Di(s,t,e,a){let o=[231,184,137,93][a],l=new po.InstancedBufferGeometry().copy(new po.IcosahedronGeometry(1,a>1?0:1)),f=new Float32Array(o*4);for(let c=0;c<o;c++)f.set([c,(.317*c+.12)%1,c*.231109%1,c*.743113%1],4*c);l.setAttribute("grain",new po.InstancedBufferAttribute(f,4)),l.instanceCount=o;let p=t(s,"Cracked fuel",l,Dl,1);p.material.depthWrite=!0,(e.id===207||e.id===222)&&p.scale.set(1.47,1,.43)}var Gi=[`
  attribute vec4 lot;
  uniform vec3 extent;
  uniform float lift;
  varying vec2 coord;
  varying vec3 thermals;
  void main(){
    float t=seconds,v=position.x,u=.5+.5*position.y;
    float age=fract(lot.y+t*(.38+.71*lot.z));
    float warm=sin(3.141593*age);
    float h=(.014+.28*lot.z+.49*lot.w*lot.w)*u;
    float azimuth=6.283185*lot.x+1.23*sin(1.7*age)-.47*h;
    float distance=(.31+.25*lot.y)*(1.-.91*u);
    float curl=9.7*u-4.1*t+lot.z*17.;
    vec2 fold=polar(curl*.67)*(.024+.049*u)*swirl;
    vec2 p=extent.xz*(distance*polar(azimuth)+fold)+gust*h*(.38+.62*h)*lift;
    vec4 center=modelViewMatrix*vec4(p.x,h*extent.y,p.y,1.);
    float size=extent.x*(.033+.097*lot.w)*(.28+.73*warm);
    center.x+=length(modelViewMatrix[0].xyz)*size*v;
    gl_Position=projectionMatrix*center;
    coord=vec2(v,u);
    thermals=vec3(warm,lot.y,age);
  }
`,`
  varying vec2 coord;
  varying vec3 thermals;
  uniform float plume;
  void main(){
    float u=coord.y,v=coord.x;
    vec3 loc=vec3(v*.52,3.8*u-1.6*seconds,thermals.y*19.);
    vec2 n=flow(loc),m=flow(loc*2.7+n.x);
    float ridge=abs(v+.64*(n.x-.5)+.22*(m.x-.5));
    float fold=exp2(-7.*ridge);
    float w=(1.-v*v)*sin(3.141593*sqrt(sat(u)));
    float tongue=w*(.34+.96*fold)*(.32+.87*n.y);
    float burn=1.-smoothstep(.19,.81,u+.1*thermals.z-.23*m.x);
    vec3 color=mix(ash,fire*1.68,smoothstep(.04,.31,u))+core*fold;
    color=mix(vec3(.086,.091,.11),color,burn);
    gl_FragColor=vec4(color,.69*tongue*thermals.x*fade*plume);
    FINISH
  }
`];function Gl(s,t){return[`
    varying vec3 entry,eye;
    uniform vec3 extent;
    uniform float lift;
    void main(){
      entry=position+vec3(0.,.5,0.);
      vec3 p=entry*extent;
      p.xz+=gust*entry.y*lift;
      eye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
      eye.xz-=gust*(eye.y/extent.y)*lift;
      eye/=extent;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }
  `,`
    varying vec3 entry,eye;
    uniform vec3 extent;
    uniform float lift,plume,soot,quiet,velocity;
    void main(){
      vec3 ray=normalize(entry-eye);
      vec3 side=mix(vec3(-1.,0.,-1.),vec3(1.),step(vec3(0.),ray));
      vec3 dist=abs(side-entry)/max(vec3(.000001),abs(ray));
      float range=min(dist.x,min(dist.y,dist.z));
      // Keep the spacing fixed along each viewing direction. Scaling
      // it to the clipped chord would cause bands wherever rays hit the floor.
      float span=1./max(max(abs(ray.x),abs(ray.z))*.5,abs(ray.y));
      float ds=span/float(${s});
      vec3 delta=ray*ds;
      float jittered=fract(52.982*.999*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      vec3 p=entry+(.407+.186*jittered)*delta;
      float weight=1.;
      vec3 radiance=vec3(0.);
      float t=seconds*velocity;
      float breeze=.42+.47*swirl;

      vec2 curvingWind=gust*lift/extent.xz;
      for(int i=0;i<${s};i++,p+=delta){
        if((float(i)+.5)*ds>range)break;
        float h=p.y;
        vec2 q=p.xz+curvingWind*(h-h*h)*.69;
        vec2 noiseSpace=q;
        float width=.51-.81*h;

        float power=1.;
        if(mode==7.){
          q=spin(9.2*h-t*2.7)*q;
          q.x=abs(q.x)-.278+.12*h;
          width=.272-.18*h;
          power=1.19;
        }
        if(mode==8.){
          q.x=max(0.,abs(q.x)-.54)*1.32;
          q.y*=.69;
          width=.34-.5*h;
        }
        if(mode==9.){
          q=vec2(length(q)-(.57-.31*h+.046*cycle),0.);
          width=.14-.165*h;
          power=.77;
        }
        if(mode==10.){
          q.x=abs(q.x)-.524+.86*h;
          q.y*=.73;
          width=.194-.117*h;
          power=.61;
        }
        if(mode==11.){
          q=vec2(length(q)-(.035+phase*.774-.164*h),0.);
          width=.155-.193*h;
          power=.7;
        }
        if(length(q)>max(width,.052)+.44*power)continue;
        vec3 a=vec3(noiseSpace*3.7,h*3.81-t*1.14);
        a.xy+=vec2(jitter,.73*jitter);
        vec2 drift=flow(a*.71+vec3(t*.12,0.,0.))-.5;
        vec2 rolling=flow(a*1.45+vec3(drift*1.82,t*.28))-.5;
        float variance=1.04*power*breeze*(1.-.84*quiet)*(.49+.51*smoothstep(0.,.26,h));
        q+=drift*variance*(.26+.67*h);
        q+=rolling*variance*(.076+.16*h);
        float rad=length(q);
        vec3 b=vec3(a.xy*1.77+drift*2.37+rolling*1.12,h*3.33-t*1.73);
        vec2 sheet=flow(b)-.5;
        vec2 detail=flow(b*2.23+vec3(sheet*.91,t*.14))-.5;
        ${t?"detail+=.41*(flow(b*4.68+vec3(rolling*2.14,-t*.47))-.5);":""}
        // Inner and outer temperature fields share the moving folds. The
        // smoke takes over as temperature drops, without a second billboard.
        float tongues=variance*(.47*sheet.x+.165*detail.x+.204*rolling.x);
        float distanceToGas=max(.038,width)-rad+variance*(.12*sheet.y+.07*detail.y);
        float sense=width-rad+tongues;
        if(mode==6.)sense+=.069*(1.-smoothstep(.0,.11,h));
        float thin=smoothstep(-.069,.074,sense);
        float hot=smoothstep(-.02,.245,sense);
        float height=sat(h/plume);
        float shallow=1.-smoothstep(.0,.137,h);
        float root=.58*shallow*sat(1.34-.72*hot+.54*sheet.y);
        float combustion=smoothstep(-.003,.016,h)*thin*(1.-smoothstep(.29,.83,height+.19*sheet.y));
        float mist=smoothstep(-.097,.153,distanceToGas)*smoothstep(.025,.35,h)
                  *(1.-smoothstep(.52,.98,h))*(.94+.77*rolling.y+.63*detail.x);
        float fold=smoothstep(.062,.36,abs(sheet.x+.61*rolling.x+.35*detail.x));
        float ridges=1.-smoothstep(.043,.26,abs(sheet.y+.23*detail.y+.24*drift.x));
        float density=combustion*(1.43+.58*fold)+1.65*soot*mist*(1.-combustion);
        float edge=max(abs(p.x),abs(p.z));
        density*=1.-smoothstep(.79,.995,edge);
        float contribution=1.-exp2(-density*ds*8.6);
        float energy=sat(.137+.81*hot-.43*h+sheet.y*.39+detail.y*.19-root+.28*fold-.16*ridges);
        vec3 base=mix(ash*.17,fire*1.13,smoothstep(.0,.54,energy));
        base=mix(base,core*1.67,smoothstep(.54,.99,energy));
        vec3 sootColor=vec3(.075,.078,.099)*(.44+2.2*ridges)+ash*.035+fire*(.09+.13*hot)*sq(1.-h);
        vec3 color=mix(sootColor,base*(.68+.46*thin)*(.84+.38*fold),sat(combustion*1.36));
        radiance+=weight*contribution*color;
        weight*=1.-contribution;
        if(weight<.019)break;
      }
      float alpha=1.-weight;
      gl_FragColor=vec4(tone(radiance/max(.002,alpha)),alpha*fade);
      FINISH
    }
  `]}var Ni={6:[3.02,6.94,3.02,2.1,1,.92],7:[2.68,8.35,2.68,1.59,1.18,.88],8:[5.31,6.32,1.86,1.61,.91,1.25],9:[4.19,5.67,4.19,1.21,.86,.61],10:[3.64,7.77,1.57,.82,1.47,.47],11:[5.18,4.05,5.18,1.04,1.19,1.06]},Nl={201:[1.23,5.67,1.23,1.33,1.37,.68],203:[2.76,6.24,2.76,1.62,1,1.2],204:[2.47,7.94,2.47,2.11,.94,1.72],205:[.68,4.69,.68,.39,.45,.09],207:[3.41,5.81,1.44,.63,.89,.53],208:[3.51,2.51,2.68,.7,.74,.57],222:[4.68,6.82,2.55,2.01,1.28,1.57],233:[3.57,6.81,1.71,.56,1.33,.53],421:[2.22,7.1,2.22,1.83,1.19,.47],422:[3.01,7.86,3.01,1.37,1.14,1.28],423:[2.83,7.51,2.83,1.55,1.15,.82],424:[2.72,7.28,2.72,2.07,.89,1.52],435:[2.97,5.62,1.59,1.31,1.29,.81],708:[3.92,5.69,3.92,1.1,.71,.46],784:[3.51,7.29,3.51,1.99,1.13,1.68],901:[2.15,5.88,2.15,1.47,1.32,1.15],991:[2.63,6.21,2.63,1.63,.93,.97]};function Ui(s,t){let e=t.kind!=="kiln",a=e?{207:8,222:8,233:10,422:7,435:10,708:9,784:7}[t.id]??6:t.variant,{uniforms:o,layer:l,copies:f,lod:p,update:c,density:d}=$i(t,a),[n,h,w,G,M,v]=e&&Nl[t.id]||Ni[a]||Ni[6],T=t.id===205,m=new Ba.Vector3(n,h,w),A=Ba.MathUtils.clamp(d,.25,1.7);l(s,"Radiant footprint",new Ba.PlaneGeometry(2,2),Li,0,{two:!0}).scale.set(n,1,w),[203,204,207,208,222,991].includes(t.id)&&Di(s,l,t,p);let k={extent:{value:m},lift:{value:G},velocity:{value:M},quiet:{value:T?1:0},plume:{value:1},soot:{value:v*(.91+.13*A)}};if(l(s,"Advected gas",new Ba.BoxGeometry(2,1,2),Gl([33,25,17,11][p],p<2),2,{uniforms:k}),a===6&&!T){let b=f(7+Math.ceil(d*17),1,p>1?12:25);l(s,"Flame veils",b,Gi,3,{uniforms:k,two:!0})}let u=T?null:l(s,"Convection sparks",f(Math.max(8,Math.floor(257*d))),_i,4,{add:!0}),x=Ba.MathUtils.smoothstep;return(b,F=0,z=0)=>{let O=c(b,F,z),ie=1,ae=1,N=1;!e&&!t.loop&&(ie=.09+.91*x(O,0,.108)-.69*x(O,.76,.98),ae=1-.81*x(O,.76,.94),N=x(O,0,.027)*(1-x(O,.9,1))),a===8&&(ae=.89+.11*Math.cos(2*Math.PI*(O-.3))),a===10&&(ae=.9+.1*Math.cos(2*Math.PI*(O-.66))),m.y=h*ie,k.plume.value=ae,k.lift.value=G*ie,o.fade.value=N,u&&u.scale.set(n/(a===8?5.31:a===9?4.19:a===10?3.64:a===11?5.18:3),m.y/7,w/(a===8?5.4:3))}}import*as Tt from"three";var Wi=[[[-.44,3.18,1.81],[1.16,2.77,2.17]],[[-1.23,4.34,1.88],[1,2.62,2.37]],[[-.62,3.29,1.68],[.74,2.67,1.95]],[[0,2.4,0],[0,2.4,0]],[[-.44,2.68,2.91],[1.04,1.68,2.91]],[[-.82,3.59,.48],[0,2.93,.58]]],Ei=.56,Oi=.8;var ks=`
uniform vec3 gem,metal,pearl,hitA,hitB;
uniform vec2 wind;
uniform float insignia,restore,zt,p,openWard,tear,afterglow,phaseA,phaseB,forceA,forceB,hand,seed,stylePower;
const float PI=3.14159265359, TAU=6.28318530718;
float sat(float v){return clamp(v,0.,1.);}
float sq(float v){return v*v;}
vec2 wheel(float a){return vec2(sin(a),cos(a));}
float hash(vec2 p){
  vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float noise2(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
float arch(float x){return 1.-abs(2.*x-1.);}
`,Ea=`
float stroke(float d,float w){
  float aa=max(.00001,.68*fwidth(d));
  return (1.-smoothstep(max(0.,w-aa),w+aa,abs(d)))*min(1.,1.37*w/aa);
}
float flare(float d,float w){return exp(-abs(d)/w);}
float ray(vec2 q,float edge){
  return min(flare(q.x,edge)*flare(q.y,edge*8.),1.)+flare(q.y,edge)*flare(q.x,edge*8.);
}
float lozenge(vec2 q,vec2 aspect){return (dot(abs(q)/aspect,vec2(1.))-1.)*min(aspect.x,aspect.y);}
float cell(vec2 q){
  const vec2 w=vec2(1.,1.7320508);
  vec2 a=mod(q+w*.5,w)-w*.5,b=mod(q,w)-w*.5;
  vec2 v=abs(dot(a,a)<dot(b,b)?a:b);
  return max(v.x,dot(v,vec2(.5,.8660254)));
}
vec3 lit(float a){return mix(metal,pearl,sat(.16+a));}
`,Oa=`
  #include <colorspace_fragment>
`,ho=`
vec3 body(float u,float v,float panel){
  vec2 d=wheel(TAU*u);
  float lat=v*PI*.5;
  float y=.105+3.62*sin(lat);
  float radius=3.62*cos(lat);
  if(hand==1.){
    lat=PI*(v-.5);
    y=2.98+2.63*sin(lat);radius=2.63*cos(lat);
  }else if(hand==2.){
    float lancet=pow(abs(cos(u*8.*PI)),3.);
    y=.105+5.61*v;
    radius=(1.-pow(v,2.38))*(3.04-.67*v)+.19*lancet*sin(v*PI);
  }else if(hand==3.){
    float inner=step(8.,panel);
    float h=(4.64-1.42*inner)*(.97+.05*cos(11.*panel));
    float profile=pow(max(0.,sin(PI*v)),.72);
    float s=(u-.5)*2.;
    d=wheel(panel*TAU/8.+inner*.393+s*(.016+.72*profile)+v*.31);
    radius=.93+inner*.49+(.55+.97*inner)*v+(1.77-.78*inner)*sin(v*PI*.92)-.33*s*s*profile;
    y=.105+h*v-.34*s*s*profile;
  }else if(hand==4.){
    float wall=fract(u*6.+.5)-.5;
    float corner=sqrt(wall*wall+.00015);
    corner=min(corner,.49)-.013*smoothstep(.454,.50,corner);
    radius=(2.91-.58*smoothstep(.68,1.,v))/cos(corner*TAU/6.);
    y=.105+(3.87+.34*pow(wall*2.*wall*2.,3.))*v;
  }else if(hand==5.){
    float r=2.74*(1.-v);
    return vec3(r*d.x,2.93+r*d.y,.58-.56*sq(1.-v));
  }
  return vec3(d.x*radius,y,d.y*radius);
}
`,Xi=`
varying vec2 xy;
void main(){
  xy=position.xy;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(xy.x,.138,xy.y,1.);
}`,Hi=Ea+`
varying vec2 xy;
void main(){
  float radius=hand==0.?3.62:hand==1.?2.03:hand==2.?3.1:hand==3.?3.3:hand==4.?3.28:2.17;
  float count=hand==5.?12.:hand==4.?6.:8.;
  float r=length(xy),a=atan(xy.x,xy.y+.00001);
  float f=(a+.0001)/TAU;
  float reveal=smoothstep(-.08,.07,p*6.6-abs(f)*1.91)*smoothstep(0.,.044,p);
  float base=r-radius;
  float rim=stroke(base,.016)+.56*stroke(base+.44,.01)+.32*stroke(base+.379,.006);
  float width=TAU/count;
  float theta=width*(fract(f*count+.5)-.5);
  vec2 q=wheel(theta)*r-vec2(0.,radius-.21);
  float diamond=lozenge(q,vec2(.394,.215));
  float pillar=lozenge(q,vec2(.152,.136));
  float star=flare(length(q),.13)*(.67+.33*sin(zt*4.+cos(a)*4.3));
  float seal=stroke(diamond,.014)+.53*stroke(diamond-.056,.008)+stroke(pillar,.009)+star;
  float tick=abs(fract(f*count*14.+.5)-.5);
  float engraving=stroke(tick,.052)*(1.-smoothstep(.036,.054,abs(base+.21)))*smoothstep(.32,.54,abs(q.x));
  // Additional rotating ring of chevrons, broken into alternating groups.
  float stamps=fract(f*count*6.+zt*.093)-.5;
  float rune=stroke(base+.58-.211*abs(stamps),.009)*(1.-smoothstep(.19,.28,abs(stamps)));
  float signet=stroke(base+.673,.006)*(.52+.28*cos(count*2.*a));
  float fire=pow(.5+.5*cos(a-3.1*zt),7.)+pow(.5+.5*cos(a+2.71*zt),15.);
  float trace=pow(sat(1.-abs(base)/.71),3.)*(.46+.37*sin(5.*a-zt*4.));
  float pool=exp(-r*r*.304)*(.19+.76*forceB);
  vec3 glow=mix(gem,metal,.50)*(.29*trace+.14*flare(base,.17)+pool+.022*exp(-r*r*.03));
  glow+=lit(.63)*(rim*(.87+.31*fire)+seal*(1.06+.19*fire)+.40*engraving+.55*rune+.56*signet+2.12*star*ray(q,.018));
  float wave=stroke(base-max(phaseB,0.)*4.,.027)*forceB;
  glow+=metal*(1.53*wave+forceA*.68*trace);
  gl_FragColor=vec4(glow*stylePower,reveal*afterglow);
`+Oa+"}";var Ri=`
vec3 emblem(float u,float v,float age){
  if(insignia==803.){
    // Six contiguous kite shields, linked by a gilded belt.
    vec2 q=vec2(fract(6.*u+.5)-.5,1.71*v-.58);
    float side=abs(q.x);
    float crest=max(side-.257,max(q.y-.29+.51*side,-q.y-.419+2.89*side*side));
    float inner=abs(crest+.071);
    float line=stroke(crest,.008)+.57*stroke(inner,.004);
    float clasp=lozenge(q,vec2(.079,.138));
    float spine=stroke(side,.005)*(1.-smoothstep(.17,.315,abs(q.y)));
    float cord=stroke(q.y+.063*cos(PI*q.x*2.),.004)*(1.-smoothstep(-.09,.025,-crest));
    float join=stroke(side-.49,.006)*smoothstep(.1,.45,q.y);
    float facet=.27*flare(crest,.041)+.12*flare(spine,.041)*step(0.,-crest);
    return vec3(line+spine+join+.56*cord+stroke(clasp,.009),.72*ray(q,.012),facet);
  }
  if(insignia==804.){
    // Segmented counter-rotating tracks.
    float angle=TAU*u;
    float r=1.-v;
    float seam=fract(5.*u+.283*zt)-.5;
    float waves=abs(r-.67-.085*seam)-.119;
    float field=smoothstep(.03,.065,-waves)*smoothstep(.05,.4,abs(seam));
    float rail=stroke(waves,.007)+.86*stroke(waves+.064,.004);
    float coil=stroke(r-.38-.087*sin(angle*7.-zt),.009);
    float ticks=stroke(fract(u*40.)-.5,.094)*(1.-smoothstep(.056,.076,abs(r-.871)));
    return vec3(rail+coil+ticks,stroke(r-.12,.009),.38*field+.47*flare(r,.132));
  }
  if(insignia==805.){
    vec2 q=wheel(u*TAU)*(1.-v);
    vec2 cruciform=vec2(abs(q.x),abs(q.y-.14));
    float crossMark=min(max(cruciform.x-.045,abs(q.y)-.506),max(cruciform.y-.045,cruciform.x-.287));
    float sun=stroke(crossMark,.008)+.31*stroke(crossMark-.064,.004);
    float crown=stroke(abs(q.y)-.24, .004)*(1.-smoothstep(.04,.31,abs(q.x)));
    return vec3(sun,.71*ray(q-vec2(0.,.14),.037)+.15*crown,.33*flare(crossMark,.051));
  }
  if(insignia==820.||insignia==822.){
    // Neighbouring fissures light in order as the rupture travels, and
    // knit in reverse order when the regeneration effect plays.
    vec2 joints=vec2(16.*u,10.*v);
    float ridge=cell(joints+.43*noise2(joints*2.7+seed))-.5;
    float mask=smoothstep(.33,.79,age);
    float crack=stroke(ridge,.022)*mask;
    float seal=flare(1.-v-tear,.079);
    return vec3(.67*crack,1.49*crack*seal,.23*mask*flare(ridge,.09));
  }
  if(insignia==839.){
    vec2 q=vec2(fract(7.*u+.5)-.5,2.1*v-.78);
    float moon=length(q)-.21,shadow=length(q-vec2(.08,.069))-.18;
    float line=stroke(moon,.006)+.42*stroke(moon-.053,.003);
    float hush=stroke(q.y+.4-.068*cos(u*TAU*14.),.005);
    float light=smoothstep(0.,.05,-moon)*smoothstep(-.024,.028,shadow);
    return vec3(line+.37*hush,.57*ray(q-vec2(.026,.043),.011),.42*light);
  }
  if(insignia==850.){
    vec2 q=vec2(fract(8.*u+.5)-.5,v*1.97-.74);
    float theta=atan(q.y,q.x+.00001);
    float r=length(q);
    float star=r-.21-.069*cos(4.*theta);
    float seal=stroke(star,.006)+.63*stroke(star-.06,.004);
    float lace=stroke(r-.36,.004)+.38*stroke(r-.391,.005);
    float border=stroke(abs(q.y)-.47,.007);
    return vec3(seal+lace+border,ray(q,.014),.29*flare(star,.051));
  }
  return vec3(0.);
}
`;var Yi=`
varying vec3 pos,eye,direction;
varying vec2 tile;
varying float panelNo;
`,Zi=Yi+ho+`
attribute vec4 info;
void main(){
  tile=uv;panelNo=info.x;
  pos=body(uv.x,uv.y,panelNo);
  vec4 view=modelViewMatrix*vec4(pos,1.);
  eye=-view.xyz;
  vec3 center=vec3(0.,hand==1.?2.98:.105,0.);
  direction=normalMatrix*(pos-center);
  gl_Position=projectionMatrix*view;
}`,Ki=Yi+Ea+Ri+`
// Construct a tangent plane at a strike. A travelling hexagonal front
// temporarily energises only cells near the actual point of contact.
vec3 pulse(vec3 location,float t,float power){
  if(power<.001)return vec3(0.);
  vec3 q=pos-location;
  float dist=length(q);
  vec3 n=hand==5.?vec3(0.,0.,1.):normalize(location-vec3(0.,hand==1.?2.98:.105,0.));
  vec3 u=normalize(cross(n,vec3(0.,1.,0.)));
  vec2 panel=vec2(dot(q,u),dot(q,cross(n,u)));
  float propagation=7.6*max(t,0.);
  float hex=cell(panel*3.48)-.5;
  float front=dist-propagation;
  float touched=1.-smoothstep(-.05,.14,front);
  float line=flare(front+.19*hex,.102);
  float shine=stroke(hex,.064)*(.76*touched+1.6*flare(front,.21));
  float hot=exp(-dist*2.7);
  float ready=.71*power*(1.-smoothstep(1.43,2.1,dist));
  return ready*lit(.78)*(1.86*line+shine*2.05+hot*2.15+.49*touched);
}
// Widening satin highlights constrained to the shell. Their tips follow
// the moving diamond knots, leaving a soft metallic brushstroke.
vec2 satin(float u,float v){
  float k=5.*(u+.059*zt)+1.4*v-.19*sin(4.1*v+.37*zt);
  float id=floor(k+.5),life=.36+.19*cos(2.*TAU*id/5.+2.*zt);
  float front=life-v;
  float start=fract(k+.5)-.5;
  float body=smoothstep(-.063,.017,front)*(1.-smoothstep(.043,.41,front));
  float width=.009+.124*body;
  float band=1.-smoothstep(.48,1.,abs(start)/width);
  float lining=.26*flare(abs(start)-width*.72,.0048)*body;
  float silk=body*band+lining;
  float glint=exp(-sq((front-.019)*21.)-sq(start*11.));
  return vec2(silk,glint);
}
void main(){
  float a=tile.x*TAU,v=tile.y;
  vec3 n=hand<1.5?normalize(direction):normalize(cross(dFdx(eye),dFdy(eye)));
  float edge=sat(1.-abs(dot(n,normalize(eye))));
  float glaze=sq(edge)*(.47+.53*edge);
  float cloud=noise2(pos.xz*1.14+vec2(.31*zt,-.27*zt)+pos.y*.91);
  float ripple=sin(a*4.+zt*6.)+.58*sin(a*7.-zt*4.);
  float cap=smoothstep(.909,1.05,openWard);
  float reveal=openWard-v+.028*ripple*(1.-cap)+.08*cap;
  float breaks=1.09-tear+(cloud-.5)*.11+.066*noise2(pos.xy*5.2)-v;
  float swept=min(reveal,breaks);
  float mask=smoothstep(-.012,.013,swept);
  float edgeLight=stroke(swept,.008)*1.59+.47*flare(swept,.027);
  float tip=1.-smoothstep(.78,.97,v);
  float flash=step(.02,tear);
  float engrave=0.,junction=0.,opaque=0.;
  float sweep=0.,spark=0.,shine=0.;
  vec3 base=mix(gem,metal,.61+.15*cloud);
  if(hand==0.){
    float longitude=tile.x*8.+zt*.184+seed;
    float wave=.35*sin(5.*v);
    float limb=fract(longitude+.5)-.5;
    float cord=abs(limb)-wave;
    vec2 node=vec2(limb,v*1.68-1.06);
    vec2 pearlNode=vec2(abs(limb)-.35,1.68*v-.523);
    float gemLine=min(abs(lozenge(node,vec2(.074,.042))),abs(lozenge(pearlNode,vec2(.086,.045))));
    float embroidery=stroke(cord,.0056)+.52*stroke(cord+.026,.0029);
    float seated=1.-smoothstep(.052,.15,length(pearlNode));
    engrave=tip*(.34*embroidery*(1.-seated)+.78*stroke(gemLine,.0063));
    junction=tip*(ray(pearlNode,.008)*.79+.86*ray(node,.007)+.15*seated);
    vec2 folded=satin(tile.x,v);
    sweep=folded.x;spark=folded.y;
    shine=.21*flare(v-.029,.086);
  }else if(hand==1.){
    vec2 q=vec2(fract(10.*tile.x+zt*.15+.5)-.5,v-.5);
    float meridian=stroke(q.x,.009);
    float belt=stroke(abs(q.y)-.126,.0024)+.74*stroke(q.y,.0034);
    float brace=stroke(abs(q.y)-.132*sin(q.x*TAU),.0025);
    float setting=lozenge(q,vec2(.168,.063));
    engrave=.97*belt+.33*meridian+.57*brace+stroke(setting,.008);
    junction=ray(q*vec2(1.,3.),.011)+.38*stroke(q.y-.221*sin(3.*a+zt),.0023);
    float band=sin(2.*a+zt*.83+v*9.);
    shine=.49*flare(band,.088)*tip+.067*pow(abs(band),6.);
    sweep=.77*exp(-sq((abs(q.y)-.09)*23.)-sq(q.x*4.));
  }else if(hand==2.){
    float lancet=fract(tile.x*8.+.5)-.5;
    vec2 q=vec2(abs(lancet),v);
    float archD=length(vec2(q.x+.52,max(0.,q.y-.224)*1.62))-.97;
    float inset=length(vec2(abs(q.x-.205)+.22,max(0.,q.y-.172)*1.41))-.39;
    vec2 bud=vec2(lancet,q.y*1.61-.967);
    float rose=length(bud)-.105-.035*cos(6.*atan(bud.y,bud.x+.0001));
    float ribs=stroke(abs(lancet)-.493,.012)+.5*stroke(abs(lancet)-.464,.005);
    float tracery=stroke(archD,.012)+.42*stroke(archD+.041,.006)+.56*stroke(inset,.007)+stroke(rose,.009);
    engrave=(ribs*.67+tracery)*tip;
    junction=ray(bud,.009)+.43*flare(rose,.044);
    shine=.32*flare(archD,.124)*tip+.21*flare(ribs-.82,.13);
    opaque=.094*tip*(1.+cos(30.*lancet));
    float ice=cell(vec2(lancet,v*2.)*5.4+1.12*cloud);
    sweep=stroke(ice-.493,.021)*pow(cloud,3.)*tip;
  }else if(hand==3.){
    float s=tile.x-.5,border=.5-abs(s);
    float vein=abs(s)-.109*sin(12.*v);
    float fine=fract(10.*v-2.6*abs(s)+.05*panelNo)-.5;
    float trail=fract(.37*zt+.13*panelNo);
    engrave=stroke(border,.008)+.36*stroke(s,.0045)+.22*stroke(fine,.011)*(1.-abs(s)*1.9);
    shine=.31*flare(border,.055)+.33*flare(v-.96,.061);
    junction=ray(vec2(s,2.76*(v-trail)),.025);
    sweep=exp(-sq(vein*8.)-sq((v-trail)*6.));
    opaque=.058;
    base=mix(gem,metal,.31+.53*v);
    mask*=smoothstep(-.005,.017,border);
  }else if(hand==4.){
    float face=fract(tile.x*6.+.5)-.5;
    vec2 q=vec2(face,v);
    float hex=cell(vec2(face,v*1.34)*6.);
    float border=.50-abs(face);
    float panel=lozenge(q-vec2(0.,.56),vec2(.295,.36));
    float burn=.54+.46*sin(23.*face+3.*zt+6.*v);
    float crack=stroke(hex-.49,.029)*pow(cloud,1.6);
    engrave=stroke(border-.02,.008)+stroke(v-.978,.007)+stroke(v-.92,.003)+stroke(panel,.005)+crack;
    junction=ray(q-vec2(0.,.56),.018)+stroke(panel+.094,.004);
    shine=.72*flare(border,.047)+.48*flare(v-.953,.043);
    opaque=.37+.12*cloud;
    base=mix(gem,metal,.15)*.29;
    sweep=burn*flare(hex-.49,.051)*cloud;
  }else{
    float radius=1.-v;
    vec2 q=vec2(fract(tile.x*12.+.43*zt+.5)-.5,radius-.743);
    float teeth=stroke(abs(q.x)-.416,.028)*(1.-smoothstep(.087,.132,abs(q.y)));
    float ridge=stroke(radius-.91,.007)+stroke(radius-.95,.0029)+stroke(radius-.54,.0057);
    float rosette=sin(a*8.-zt)*.22+.374-radius;
    float dart=lozenge(q,vec2(.31,.13));
    engrave=teeth*.53+ridge+.87*stroke(dart,.009)+stroke(rosette,.008);
    junction=ray(q,.012)+1.1*stroke(radius-.153,.008);
    shine=.74*flare(radius-.93,.046)+.32*flare(rosette,.041);
    sweep=exp(-radius*9.);
    opaque=.199;
    base=mix(gem,metal,sq(edge));
  }
  if(insignia>0.){
    vec3 glyph=emblem(tile.x,v,p);
    if(insignia==803.||insignia==839.||insignia==850.){
      engrave=glyph.x*tip;junction=glyph.y*tip;shine+=glyph.z*tip;
      sweep*=.17;spark*=.18;
    }else if(insignia==804.){
      engrave=glyph.x;junction=glyph.y;shine=glyph.z;
    }else{
      if(insignia==805.)engrave*=smoothstep(.47,.59,1.-v);
      engrave+=glyph.x;junction+=glyph.y;shine+=glyph.z;
    }
  }
  float back=(gl_FrontFacing!=(hand==5.))?1.:.53;
  vec3 contact=pulse(hitA,phaseA,forceA)+pulse(hitB,phaseB,forceB);
  vec3 light=base*(.058+.045*cloud+.35*glaze+shine);
  light+=lit(.43)*(.65*engrave+1.18*junction+.47*sweep);
  light+=lit(.76)*(.94*spark+.76*pow(edge,10.));
  light+=contact;
  float closure=exp(-sq((p-.373)*50.));
  light+=lit(.87)*closure*(.078+2.4*flare(v-.957,.064));
  light=light*mask+lit(.82)*edgeLight*(1.+flash*.45);
  float alpha=sat(.086+opaque+.19*edge+.50*sweep+.27*engrave+.39*glaze)*mask+.52*edgeLight;
  // Subpixel coverage at tangency suppresses stair-stepping against a dark sky.
  float coverage=hand<1.5?smoothstep(-.23,.89,(1.-edge)/max(.001,fwidth(edge)*1.61)):1.;
  gl_FragColor=vec4(light*(stylePower*back),sat(alpha*back))*restore*coverage;
`+Oa+"}";var Ji=`
varying vec4 strand;
varying float strength;
`,Qi=Ji+ho+`
attribute vec4 info;
vec3 flight(float trail){
  float kind=info.x,turn=info.y,age=info.z;
  if(kind==0.){
    float lead=max(0.,p-trail*.105);
    float v=smoothstep(.15,.37,lead);
    float u=.33+lead*(5.6+.34*turn)+turn*.5;
    return body(u,sat(v),0.)+vec3(0.,.079,.001);
  }
  if(kind==1.){
    float phi=TAU*trail+age+zt*.77;
    vec2 d=wheel(phi);
    if(hand==1.){
      // Two precessing elliptical paths anchored over the levitating sphere.
      float tilt=turn*.88+.18*sin(zt);
      vec3 q=vec3(d.x*3.93,d.y*3.52*sin(tilt),d.y*3.52*cos(tilt));
      float a=zt*.32;
      vec2 w=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xz;
      return vec3(w.x,2.98+q.y,w.y);
    }
    if(hand==5.)return vec3(3.12*d.x,2.93+2.86*d.y,turn*.62*sin(phi+zt));
    float positionY=mix(.1,5.3,trail);
    float radius=3.37-.49*trail;
    return vec3(radius*d.x,positionY,radius*d.y);
  }
  float k=kind==2.?phaseA:phaseB;
  vec3 target=kind==2.?hitA:hitB;
  vec3 course=normalize(kind==2.?vec3(-2.87,4.52,3.54):vec3(5.,3.72,4.48));
  if(hand==5.&&kind==3.&&k>=0.)course=vec3(-.72,.44,.55);
  float seconds=(hand==5.&&kind==3.&&k>0.?k:-k);
  return target+course*(max(0.,seconds)*24.+trail*3.);
}
void main(){
  float t=uv.x,k=info.x;
  vec3 at=flight(t);
  vec3 tangent=flight(t+.001)-at;
  vec3 axis=mat3(modelViewMatrix)*tangent;
  vec2 normal=normalize(vec2(-axis.y,axis.x)+vec2(.0000001));
  float width=.23,fade=1.;
  float area=smoothstep(0.,.038,t);
  if(k==0.){
    float inlet=smoothstep(.001,.043,p-.083*t);
    fade=inlet*(1.-smoothstep(.338,.424,p))*(info.y>0.?.18:1.);
    width=(.033+.21*area)*(1.-t)+.015;
  }else if(k==1.){
    width=.094;
    fade=smoothstep(.12,.314,p)*(1.-smoothstep(.801,.956,p));
    if(hand==2.)fade*=.42*sin(t*PI);
  }else{
    float local=k==2.?phaseA:phaseB;
    float release=hand==5.&&k==3.?.25:.063;
    fade=smoothstep(-.32,-.18,local)*(1.-smoothstep(0.,release,local));
    width=.027+.063*(1.-t);
  }
  vec4 view=modelViewMatrix*vec4(at,1.);
  view.xy+=normal*position.y*2.*width*length(modelMatrix[0].xyz);
  gl_Position=projectionMatrix*view;
  strand=vec4(k,t,position.y*2.,info.z);
  strength=fade;
}`,er=Ji+Ea+`
void main(){
  float kind=strand.x,t=strand.y,d=strand.z;
  float silk=1.-smoothstep(.42,.93,abs(d));
  float core=exp(-4.3*d*d);
  float thread=stroke(abs(d)-.43,.052);
  float eye=exp(-sq((t-.05)*13.));
  vec3 c=lit(.43*eye)*(silk*.76+core*.84+thread*.49+eye*core*2.7);
  float a=strength;
  if(kind==1.){
    float angle=t*TAU+strand.w;
    float bead=fract(18.*t+.5)-.5;
    float knot=exp(-sq(bead*15.));
    float lead=pow(.5+.5*cos(angle-zt*2.47),36.);
    c=lit(.68)*(.23*thread+core*(.41+1.95*knot+1.45*lead));
  }else{
    a*=(1.-t)*(1.-smoothstep(.78,1.,t));
    if(kind>1.)c=lit(.72)*(1.56*core+1.37*eye);
  }
  gl_FragColor=vec4(c*stylePower,a);
`+Oa+"}";var Zo=`
varying vec2 tile;
varying vec3 state;
`,tr=Zo+ho+`
attribute vec4 info;
void main(){
  float a=info.x,h=info.y,seed0=info.z,seed1=info.w;
  vec3 start=body(a,h,floor(seed0*16.));
  float delay=.012+.1*(1.-h)+.009*seed0;
  float flight=max(p-.801-delay,0.);
  float progress=flight*7.7;
  float size=(.105+.376*seed0)*smoothstep(0.,.062,progress)*(1.-smoothstep(.42,.91,progress));
  vec3 direction=normalize(vec3(start.x,.1,start.z));
  vec3 q=start+direction*progress*(.76+2.06*seed1);
  q.y+=progress*(2.76+3.46*seed0)-progress*progress*5.45;
  q.xz+=wind*.14*progress*progress;
  // Each panel tumbles in object space. Its centre is found on the same
  // parametric surface used for the intact ward, even while scrubbing.
  float tilt=seed0*TAU+progress*(4.+4.8*seed1),spin=a*TAU+progress*3.59;
  vec3 right=vec3(cos(spin),0.,sin(spin));
  vec3 up=vec3(sin(spin)*sin(tilt),cos(tilt),-cos(spin)*sin(tilt));
  q+=size*2.*(right*position.x+up*position.y*(1.+.62*seed1));
  float opacity=1.-smoothstep(.872,.985,p);
  tile=position.xy*2.;
  state=vec3(opacity*step(.0001,size),seed0,sin(spin-tilt));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
}`,ar=Zo+Ea+`
void main(){
  float count=4.+floor(state.y*3.);
  vec2 q=tile;
  q.x+=q.y*(state.y-.5)*.49;
  float side=TAU/count;
  float angle=mod(atan(q.x,q.y+.00001)+side*.5,side)-side*.5;
  float d=cos(angle)*length(q)-.635;
  float border=stroke(d,.034);
  float plane=1.-smoothstep(-.046,.028,d);
  float facet=.42+.42*smoothstep(-.032,.032,angle);
  float reflection=.64+.36*state.z;
  vec3 color=mix(gem,metal,.45)*(.39+.46*reflection)*facet;
  color+=pearl*pow(sat(state.z),10.)*.92;
  color=color*plane+lit(.71)*(1.8*border+.28*flare(d,.083));
  gl_FragColor=vec4(color*state.x*stylePower,sat(.66*plane+.19*border)*state.x);
`+Oa+"}",or=Zo+`
attribute vec4 info;
void main(){
  float k=info.x,angle=info.y,rand=info.z,x=info.w;
  vec2 d=wheel(angle);
  float width=.08,height=.08,tint=x,orient=0.,opacity=1.;
  vec3 at=vec3(0.);
  if(k==0.){
    float life=fract(zt*(.12+.23*x)+rand);
    float radius=1.86+1.94*x;
    vec2 polar=wheel(angle+.23*zt);
    vec2 drift=polar*radius+wind*sq(life)*.11;
    at=vec3(drift.x,.11+life*(1.4+3.53*x),drift.y);
    width=.025+.061*x*x;height=width;
    opacity=sin(life*PI)*smoothstep(.04,.31,p)*(1.-smoothstep(.82,.94,p));
    opacity*=.29+.57*sq(sin(zt*(3.+x)+angle));
  }else if(k<3.){
    float local=k==1.?phaseA:phaseB;
    float age=sat(local/(.22+rand*.46));
    float reach=age*(.73+2.46*rand);
    vec3 n=vec3(d.x,.88*d.y+.38,1.15*(x-.5));
    at=(k==1.?hitA:hitB)+n*reach;
    if(hand==3.)at=vec3(d.x*2.7,.3+5.23*rand,d.y*2.7)+n*reach;
    at.y+=.86*age-1.6*age*age;
    at.xz+=wind*.096*age*age;
    height=.043+(.198+rand*.33)*(1.-age)*x;
    width=.028+.035*x;orient=-angle;
    opacity=smoothstep(.002,.052,age)*(1.-smoothstep(.15,.83,age));
  }else if(k==3.){
    float dawn=smoothstep(.0,.121,p-rand*.031);
    float lift=smoothstep(.105,.188,p);
    float radius=1.29*(1.-lift);
    vec2 star=wheel(angle+.65*zt);
    at=vec3(radius*star.x,2.44+.77*star.y+.94*lift,radius*star.y*.43);
    width=.287;height=.34;orient=-angle-.65*zt;
    opacity=dawn*(1.-lift);
  }else if(k==4.){
    float arrival=smoothstep(.038,.175,p);
    at=vec3(0.,2.44+arrival*.97,0.);
    width=.76+.65*arrival;height=width;
    opacity=arrival*(1.-smoothstep(.182,.254,p));orient=zt*.36;
  }else if(k==5.){
    at=x<.5?hitA:hitB;
    width=x<.5?1.07:1.55;height=width*.63;
    opacity=x<.5?forceA:forceB;orient=.1;
  }else if(k==7.){
    float summit=hand==0.?3.725:hand==1.?5.61:hand==2.?5.716:hand==3.?3.45:hand==4.?3.91:2.93;
    at=vec3(0.,summit,hand==5.?.58:0.);
    width=2.63;height=.73;
    opacity=exp(-sq((p-.373)*50.));
  }else{
    float radius=hand==0.?3.41:hand==1.?1.82:hand==2.?2.89:hand==3.?3.09:hand==4.?3.07:1.96;
    at=vec3(d.x*radius,.174,d.y*radius);
    width=.74;height=.43;
    opacity=(.18+.28*sq(cos(zt+angle)))*smoothstep(.072,.24,p)*afterglow;
  }
  vec4 view=modelViewMatrix*vec4(at,1.);
  vec2 axis=wheel(orient);
  vec2 offset=mat2(axis.y,axis.x,-axis.x,axis.y)*(position.xy*vec2(width,height));
  view.xy+=2.*offset*length(modelMatrix[0].xyz);
  tile=position.xy*2.;state=vec3(k,opacity*restore,tint);
  gl_Position=projectionMatrix*view;
}`,sr=Zo+Ea+`
float rod(vec2 a,vec2 b){
  vec2 line=b-a;
  vec2 delta=tile-a;
  return length(delta-line*sat(dot(delta,line)/dot(line,line)));
}
void main(){
  float kind=state.x,opacity=state.y,r=length(tile);
  float intensity=2.1*exp(-8.*r*r);
  if(kind==3.){
    vec2 base=vec2(0.,.72),left=vec2(-.49,-.54),right=vec2(.49,-.54);
    float shape=floor(4.*state.z);
    float line=min(rod(base,left),rod(base,right));
    if(shape==0.)line=min(line,rod(vec2(-.33,-.1),vec2(.33,-.1)));
    if(shape==1.)line=min(line,rod(left,right));
    if(shape==2.)line=min(rod(base,vec2(0.,-.77)),min(rod(left,-left),rod(right,-right)));
    if(shape==3.)line=min(rod(base,vec2(0.,-.77)),abs(lozenge(tile,vec2(.55,.74))));
    intensity=1.52*stroke(line,.077)+.44*flare(line,.144);
  }else if(kind>3.){
    intensity=1.79*exp(-5.3*r)+ray(tile,.023)+1.62*exp(-92.*r*r);
    intensity*=1.-smoothstep(.6,.993,r);
  }else if(kind==0.)intensity+=ray(tile,.039);
  gl_FragColor=vec4(lit(.48+.25*state.z)*intensity*stylePower,opacity);
`+Oa+"}";var Ul={801:0,803:0,804:5,805:5,807:2,820:0,822:1,833:3,839:0,850:0};function ir(s,t){return Wl(s,t,Ul[t.id]??0,!0)}function Wl(s,t,e,a){a&&t.size>1.16&&s.scale.setScalar(1.055/t.size);let o=t.lod|0,l=[1,.75,.49,.33][o],[f,p]=Wi[e],[c,d,n]=t.colors.map(E=>new Tt.Color(E)),h=(t.seed??t.id)*.01363%1,w={natural:.78,stylized:1.04,toon:1.19}[t.style]??1,G={insignia:a?t.id:0,restore:1,gem:c,metal:d,pearl:n,seed:h,stylePower:w,hand:e,hitA:new Tt.Vector3(...f),hitB:new Tt.Vector3(...p),wind:new Tt.Vector2,zt:0,p:0,openWard:0,tear:0,afterglow:0,phaseA:0,phaseB:0,forceA:0,forceB:0},M=Object.fromEntries(Object.entries(G).map(([E,oe])=>[E,{value:oe}]));function v(E,oe,X,R,Z,D=!1){let _=new Tt.ShaderMaterial({uniforms:M,vertexShader:ks+X,fragmentShader:ks+R,blending:D?Tt.NormalBlending:Tt.AdditiveBlending,premultipliedAlpha:D,forceSinglePass:!0,transparent:!0,depthWrite:!1,side:Tt.DoubleSide}),B=new Tt.Mesh(oe,_);return B.name="Aureole / "+E,B.renderOrder=Z,B.frustumCulled=!1,s.add(B),B}let T=E=>Math.ceil(E*l);function m(E,oe=1,X=1){let R=new Tt.InstancedBufferGeometry().copy(new Tt.PlaneGeometry(1,1,oe,X));return R.instanceCount=E.length/4,R.setAttribute("info",new Tt.InstancedBufferAttribute(new Float32Array(E),4)),R}let A=[];for(let E=0;E<(e===3?16:1);E++)A.push(E,0,0,0);let S=v("Laminated light",m(A,e===3?T(18):12*T(16),T(e===3?36:78)),Zi,Ki,4,!0);v("Ground engraving",new Tt.PlaneGeometry(12,12),Xi,Hi,2);let k=a&&t.loop,u=!a&&e!==3,x=[],b=[],F=[];k||x.push(0,0,0,0,0,1,0,0),[1,2,5].includes(e)&&x.push(1,1,0,0,1,-1,Math.PI,0),u&&x.push(2,0,0,0,3,0,0,0),x.length&&v("Silk trails",m(x,T(136)),Qi,er,5);let z=Math.min(1.7,Math.max(.06,t.density??1)),O=E=>Tt.MathUtils.euclideanModulo(Math.sin(E*37.53+h*3.1)*18362.33,1),ie=Math.PI*2;for(let E=0;E<Math.ceil(z*210);E++)b.push(0,ie*O(E+1),O(E+264),O(E+539));if(u||e===3)for(let E=1;E<=2;E++){let oe=Math.ceil((E===1?98:245)*z);for(let X=0;X<oe;X++)b.push(E,ie*O(X+4*E),O(X+718),O(X+277))}if(!k){for(let E=0;E<8;E++)b.push(3,ie*E/8,O(E+18),E%4*.26);b.push(4,0,0,0)}u&&b.push(5,0,0,0,5,0,0,1),k||b.push(7,0,0,0);let ae=e===4?6:e===5?12:8;for(let E=0;E<ae;E++)b.push(6,ie*E/ae,0,1);v("Glyphs and sparks",m(b),or,sr,8);let N=Math.ceil((e===2?112:76)*Math.sqrt(z));if(!k&&e!==3&&e!==5)for(let E=0;E<N;E++)F.push(E*.618034%1,.12+.73*O(E+131),O(E+341),O(E+659));let W=F.length&&v("Tumbling glass",m(F),tr,ar,6,!0),U=(E,oe,X)=>Tt.MathUtils.smoothstep(E,oe,X);return(E,oe=0,X=0)=>{let R=E/t.duration,Z=a&&t.id===822,D=k?.46:Z?.957-.518*U(R,0,.82):R;M.restore.value=Z?1-U(R,.816,1):1;let _=U(D,.18,.405),B=U(D,.804,.949),i=(D-Ei)*t.duration,r=(D-Oi)*t.duration;M.zt.value=E,M.p.value=D,M.wind.value.set(oe,X),M.openWard.value=_*1.12-.06,M.tear.value=B*1.26,M.afterglow.value=(1-U(D,.88,1))*M.restore.value,M.phaseA.value=i,M.phaseB.value=r,M.forceA.value=i<0||e===3||a?0:Math.exp(-5.3*i),M.forceB.value=r<0||e===3||a?0:Math.exp(-7.3*r),S.visible=D>.183&&D<.95,W&&(W.visible=D>.801&&D<.986)}}var rr={8:22,15:5,21:2,22:3,23:16,24:150,25:12,26:18,439:0,445:50,470:22},El=new Set([801,803,804,805,807,820,822,833,839,850]);function nr(s){return s.mod?null:s.kind==="meteor"&&![443,549,717,731,953,959].includes(s.id)?Ii:s.kind==="wind"?ji:s.kind==="steps"&&rr[s.id]!=null?(t,e)=>Co(t,{...e,variant:rr[e.id]}):s.kind==="vortex"&&[76,168,607].includes(s.id)?(t,e)=>Fi(t,{...e,variant:2}):s.kind==="flame"&&![405,420].includes(s.id)?Ui:s.kind==="shield"&&El.has(s.id)?ir:null}function Ol(s){let t=!s.cadence||s.cadence==="auto"?s.style==="toon"?15:0:Number(s.cadence);return Number.isFinite(t)?t:0}function lr(s,t){let e=Ol(s);return e>0?Math.floor(t*e+1e-7)/e:t}import*as Tr from"three";import*as pt from"three";var{sin:Ue,cos:Jt,PI:Ft}=Math,oo=2*Ft,Qt=(s,t,e)=>pt.MathUtils.smoothstep(s,t,e),zs=(s,t=0,e=0,a=0)=>{let o=new pt.Group;return s.add(o),o.position.set(t,e,a),o};function cr(s,t){let{mesh:e,batch:a,fine:o,start:l,shade:f,glow:p}=Da(s,t),c=t.id===2711||t.id===2778,d=t.id===2778,n=t.id===2732,h=zs(s),w=o?64:32,G=(k,u,x="bronze",b=0)=>{let F=new pt.LatheGeometry(u.map(([z,O])=>new pt.Vector2(z,O)),w);if(b){let z=F.attributes.position;for(let O=0;O<z.count;O++){let ie=oo*Math.floor(O/u.length)/w,ae=1+b*Math.sin(Ft*(O%u.length)/(u.length-1))*Math.cos(ie*16);z.setXYZ(O,z.getX(O)*ae,z.getY(O),z.getZ(O)*ae)}F.computeVertexNormals()}return e(k,F,x)},M=(k,u,x,b,F="bronze")=>{let z=e(k,new pt.TorusGeometry(x,b,6,w),F,u);return z.rotation.x=Ft/2,z},v=(k,u,x,b="jewel")=>{let F=e(k,new pt.OctahedronGeometry(1),b,u);return F.scale.set(x,x*1.72,x),F},T=a(pa(0,t.id),"light",o?320:100),m=a(pa(0,t.seed),"bronze",150,h),A=G(h,[[0,0],[.86,0],[.89,.07],[.83,.13],[.73,.14],[.68,.22],[.36,.34],[.24,.42],[.15,.62],[.1,1.08],[.17,1.18],[.29,1.27]]);M(h,.145,.755,.022,"light"),M(h,.33,.41,.054);let S;if(c){G(h,[[.25,1.24],[.31,1.39],[.38,1.52],[.79,1.76],[1,2.01],[1.04,2.35],[1.16,2.58],[1.11,2.58],[.97,2.27],[.81,1.98],[0,1.61]],"dark",.069),G(h,[[.18,1.18],[.3,1.3],[.35,1.46],[.72,1.7],[.91,1.85],[1,2],[.88,1.97]],"bronze",.046),M(h,2.55,1.14,.067),M(h,2.59,1.12,.021,"light"),M(h,2.06,1.02,.054),M(h,2.38,1.063,.041),v(h,.91,.205);let k=e(h,new pt.CylinderGeometry(1.055,.9,.09,w),"plasma",2.45);for(let F of[-1,1]){let z=[[1,1.83],[1.38,1.98],[1.61,2.53],[1.45,2.82],[1.17,2.69],[1.3,2.52]],O=new pt.CatmullRomCurve3(z.map(([ie,ae])=>new pt.Vector3(ie*F,ae,0)));e(h,new pt.TubeGeometry(O,34,.083,7,!1),"bronze"),v(h,2.49,.104,"light").position.x=F*1.3}let u=v(h,2.8,.34,"plasma"),x=a(new pt.SphereGeometry(1,7,5),"light",450,h),b=a(new pt.OctahedronGeometry(1),"light",12,h);S=(F,z,O)=>{h.position.y=.12+.48*Qt(F,0,.26)-.39*Qt(F,.72,.95)+.072*Ue(z*2.35),h.rotation.y=.27*Ue(z*1.52),k.position.y=2.24+.29*Qt(F,.08,.56);for(let _=0;_<16;_++){let B=_*oo/16;m.add(1.03*Jt(B),2.235,1.03*Ue(B),.108,.185,.108,0,-B),m.add(.71*Jt(B),1.729,.71*Ue(B),.078,.36,.078,0,-B,-.89)}x.begin(),b.begin();let ie=Qt(F,.08,.49)*(1-Qt(F,.68,.97)),ae=Qt(F,.31,.71),N=2.62+1.23*ae;if(u.position.y=N,u.scale.setScalar(d?.57*ie:.255*ie),u.rotation.set(z,z*1.7,.32),d)for(let _=0;_<10;_++){let B=_*Ft/5+z*.63;b.add(.76*Jt(B)*ae,N+.76*Ue(B)*ae,.12*Ue(3*B),.108*ie,(_%2?.26:.86)*ie,.098,0,0,B-Ft/2)}let W=h.position.y,{arc:U,ribbon:E,hor:oe,polar:X,flare:R}=O,Z=[0,W+2.55,0],D=[0,W+N,0];if(d)for(let _=0;_<5;_++){let B=z*.63+_*oo/5;E(C=>oe(Z,(1-C)*1.13,B-C*3.71,(N-2.55)*C),.112*ie,3.8,z+_);let r=X(D,1.62*ae,B);R(r,.47*ie,ie),E(C=>X(D,1.54*ae*C,B+.67*(1-C),.14*Ue(Ft*C)),.129*ie,1.6,z+_)}for(let _=0;_<9;_++){let B=_*2.4+.22*Ue(4*z+_)-h.rotation.y,i=Qt(F,.23,.61),r=Qt(F,.67,.982),C=Y=>{let j=r+(i-r)*Y;return oe(Z,1.09+j*(.67+.34*Ue(9*_)),B+.14*j*Ue(_+7*j),.45*j-(2.92+W)*j*j)};E(C,(d?.051:.127)*(i-r),2.28,z+_);let g=C(1);if(i>.99){let Y=(z*1.18+_*.371)%1,j=Qt(F,.611,.731);U([g[0],.128,g[2]],.083+.48*Y,0,oo,.039,Ue(Y*Ft)*(1-r)*j,Ft/2)}}p.add(0,W+N,.39,ie*(d?2.54:1.55)),p.add(0,W+2.67,.62,1.97*ie,.73*ie);for(let _=0;_<9;_++){let B=_*2.4+.22*Ue(4*z+_);for(let i=0;i<(o?42:19);i++){let r=(i/(o?42:19)+z*.91+_*.13)%1,C=1.09+r*(.67+.34*Ue(9*_))+.039*Ue(31*r+_),g=B+.14*r*Ue(_+r*7),Y=(.047+.017*Ue(17*r+3*z+_))*(1-r*.68)*Qt(F,.24+.31*r,.41+.32*r)*(1-Qt(F,.66+.16*r,.94+.06*r));x.add(C*Jt(g),2.55+.45*r-(2.92+W)*r*r,C*Ue(g),Y,Y*(1+4*r),Y)}}for(let _=0;_<46;_++){let B=(z*.68+_*.619)%1,i=_*4.44+B*3.4,r=(1-B)*(.92+.36*Ue(_)),C=.056*(.7+.3*Ue(6*_))*Ue(Ft*B)**.43*(1-Qt(F,.44,.74));x.add(r*Jt(i),5.05-2.49*B*B,r*Ue(i),C,C*(1+B*2),C)}}}else{A.scale.y=1.26,G(h,[[.24,1.43],[.16,1.75],[.12,2.96],[.26,3.36],[.14,3.42],[0,4.52]],"dark",.09);for(let ie of[1.61,2.97,3.1,3.35])M(h,ie,.192,.041);let k=zs(h,0,3.46),u=e(h,new pt.TorusGeometry(.35,.068,7,36),"bronze",3.46);u.position.z=.2,v(h,3.46,.21,"light").position.z=.27;let x=[],b=new pt.CylinderGeometry(1,1,1,12),F=a(b,"bronze",32,h);for(let ie of[-1,1]){let ae=new pt.CatmullRomCurve3([[0,0],[.43,.17],[1.34,.04],[2.12,.14],[2.27,.36]].map(([W,U])=>new pt.Vector3(ie*W,U,0)));e(k,new pt.TubeGeometry(ae,24,.096,7,!1),"bronze");let N=zs(k,ie*2.12,.13);x.push(N),G(N,[[0,-1.92],[.28,-1.88],[.68,-1.71],[.85,-1.52],[.81,-1.52],[.54,-1.72],[0,-1.81]],"bronze",.055),M(N,-1.52,.83,.035,"light");for(let W=0;W<3;W++){let U=W*oo/3+Ft*.5,E=new pt.LineCurve3(new pt.Vector3,new pt.Vector3(.82*Jt(U),-1.52,.82*Ue(U)));e(N,new pt.TubeGeometry(E,2,.017,5,!1),"bronze")}if(!n){let W=v(N,-1.18,ie<0?.39:.254,ie<0?"jewel":"plasma");W.rotation.z=.29*ie}}let z=(ie,ae,N,W=0)=>{let U=ie?1:-1,E=k.rotation.z,oe=E+x[ie].rotation.z;return[U*2.12*Jt(E)-.13*Ue(E)+ae*Jt(oe)-N*Ue(oe),3.46+U*2.12*Ue(E)+.13*Jt(E)+ae*Ue(oe)+N*Jt(oe),W]},O=a(new pt.OctahedronGeometry(1),"plasma",96,h);S=(ie,ae,N)=>{let{ribbon:W,flare:U,arc:E,stroke:oe,sub:X}=N,R=n?Qt(ie,.189,.819):Qt(ie,.31,.63),Z=Math.max(0,ie-(n?.71:.63)),D=(n?1:-1)*(.288-.596*R+.117*Ue(42*Z)*Math.exp(-9*Z));h.rotation.y=.27*Ue(ae*.86);let _=([B,i,r])=>[B*Jt(h.rotation.y)+r*Ue(h.rotation.y),i,r*Jt(h.rotation.y)-B*Ue(h.rotation.y)];k.rotation.z=D,F.begin(),O.begin();for(let B=0;B<2;B++){let i=B?1:-1,r=x[B];r.rotation.z=-D+.047*Ue(ae*4.28+i)+i*.063*Ue(23*Z)*Math.exp(-9*Z);let C=_(z(B,0,-1.15));p.add(...C,1.14,1.14);for(let j=0;j<3;j++)for(let P=1;P<=15;P++){let V=P/15,$=j*oo/3+Ft*.5;m.add(...z(B,.82*V*Jt($),-1.52*V,.82*V*Ue($)),.037,.061,.035,0,ae+j)}let g=Qt(ie,.23+.24*B,.43+.24*B);if(E([C[0],.133,C[2]],.56+g,0,oo,.067,.79*Ue(Ft*g),Ft/2),n)continue;let Y=Qt(ie,.17,.63);for(let j=0;j<4;j++)W(V=>{let $=ae*(B?2.36:-.79)+j*Ft*.5+V*3.4,q=(B?.33:.54)*Ue(Ft*V);return _(z(B,q*Jt($),-1.71+V*(B?.47+Y*1.77:1.07),q*Ue($)))},B?.077+.092*Y:.069,2.52,ae+j);if(B){for(let P=0;P<84;P++){let V=(ae*.77+P*.618)%1,$=P*2.43+V*3.6,q=.33*(1-V),L=.066*Ue(Ft*V);O.add(...z(B,q*Jt($),-1.59+V*2.13*Y,q*Ue($)),L,L*3.4,L,0,$,.13*Ue(P))}U(C,1.03+Y*.83,.88);let j=_(z(B,0,-1.71+.47+Y*1.77));oe(23,.084*Y,.76,P=>X(j,-j[0]*P,.88*Ue(Ft*P)+(3.46-j[1])*P,-j[2]*P))}}if(n)for(let B=0;B<19;B++){let i=.08+.029*B,r=Qt(ie,i,i+.281),C=(B%3-1)*.233,g=.24*Ue(B*12.32),Y=Math.floor(B/3),j=z(0,C,-1.72+.049*(6-Y),g),P=z(1,C,-1.72+.049*Y,g),V=L=>[j[0]+L*(P[0]-j[0]),j[1]+L*(P[1]-j[1])+Ue(Ft*L)*(2.21+.53*Ue(B*31)),g+.33*Ue(Ft*L)],$=V(r);F.add(...$,.147,.049,.147,.21*Ue(r*Ft)+4*Ft*r,B,3*Ft*r);let q=Math.max(0,r-.24);r>0&&r<1&&oe(17,.047*Ue(r*Ft),.89,L=>_(V(r*(1-L)+q*L)),.88),U(_(P),.61,Math.exp(-((ie-i-.281)**2)*3151))}}}return(k,u,x,b)=>{let F=k/t.duration;if(l(k,F),T.begin(),m.begin(),S(F,k,b),f.add(.08,.046,0,3.32,2.47,1,-Ft/2),!c)for(let O of[-1,1])f.add(2*O,.04,0,2.6,1.94,1,-Ft/2);let z=Math.min(o?285:75,Math.round(185*t.density));for(let O=0;O<z;O++){let ie=(k*(.22+.087*Jt(O))+O*.618)%1,ae=O*17.53+ie*(1.14+Ue(O)),N=(c?.96:1.84)+.4*Ue(O*4.15+ie*6)+ie*.8,W=(.012+.009*Ue(73*O))*Ue(Ft*ie);T.add(N*Jt(ae)+u*.063*ie,.14+4.43*ie,N*Ue(ae)+x*.07*ie,W,W*(2.4+Ue(O)),W,ie,O,ae*.15)}}}import*as vt from"three";function fr(s,t){let{sin:e,cos:a,PI:o}=Math,l=2*o,f=vt.MathUtils.clamp(t.lod|0,0,3),p=f<2,c={natural:1,stylized:2,toon:3}[t.style]||0,d=X=>({value:X}),[n,h,w]=t.colors.map(X=>new vt.Color(X)),G={ink:d(n),amethyst:d(h),honey:d(w),t:d(0),life:d(0),h:d(2.45),lock:d(0),power:d(0),flare:d(0),openFan:d(0),burst:d(0),styleId:d(c),lod:d(f),wind:d(new vt.Vector2),noiseLevel:d(t.turbulence??1)},M=`
    uniform vec3 ink,amethyst,honey;
    uniform vec2 wind;
    uniform float t,life,h,lock,power,flare,openFan,burst,styleId,lod,noiseLevel;
    const float TAU=6.28318530718;
    const vec3 ice=vec3(.21,.89,1.);
    const vec3 gold=vec3(1.,.51,.115);
    float sat(float a){return clamp(a,0.,1.);}
    float hash(vec2 p){
      vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
      a+=dot(a,a.yzx+33.33);
      return fract((a.x+a.y)*a.z);
    }
    float cloud(vec2 p){
      vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    vec2 polar(float a){return vec2(cos(a),sin(a));}
    vec3 palette(float i){
      vec3 c=i<.5?vec3(.96,.034,.174):i<1.5?vec3(1.,.284,.036):i<2.5?vec3(1.,.76,.132):
        i<3.5?vec3(.009,.96,.43):i<4.5?vec3(.008,.388,1.):vec3(.391,.042,1.);
      return mix(c,mix(amethyst,honey,.27),.15)+.09*ink;
    }
    vec3 grade(vec3 col){
      if(styleId==1.)return mix(col,vec3(dot(col,vec3(.25,.65,.1))),.29)*.81;
      if(styleId==2.)return col*1.14;
      if(styleId==3.)return floor(col*6.+.34)/6.;
      return col;
    }
  `;function v(X,R,Z,D,_,B=!1){let i=new vt.ShaderMaterial({uniforms:G,side:vt.DoubleSide,transparent:!0,forceSinglePass:!0,depthWrite:B,blending:B?vt.NormalBlending:vt.AdditiveBlending,vertexShader:M+Z,fragmentShader:M+D.replace("FINAL",`
#include <colorspace_fragment>
`)}),r=new vt.Mesh(R,i);return r.name="Royal prism / "+X,r.renderOrder=_,r.frustumCulled=!1,s.add(r),r}let T=[],m=[],A=[];function S(X,R,Z,D){T.push(X[0],X[1],X[2]),m.push(R,X[3]??0,X[4]??0),A.push(Z,D)}function k(X,R,Z,D=0){S(X,D,0,0),S(R,D,1,0),S(Z,D,0,1)}function u(X,R,Z,D,_=0){k(X,R,Z,_),k(Z,D,X,_)}let x=(X,R,Z,D=0,_=0)=>[R*a(X),Z,R*e(X),D,_];function b(X,R){for(let Z=0;Z<X;Z++)R(Z*l/X,(Z+1)*l/X,Z)}b(10,(X,R,Z)=>{let _=x(X,.88,.18),B=x(R,.88,.18);k([0,-1.62,0],_,B);let i=x(X+.1*o,.64,.82),r=x(X,.39,1.22),C=x(R,.39,1.22);k(_,B,i),k(_,i,x(X-.1*o,.64,.82)),k(r,i,C),k(r,x(X-.1*o,.64,.82),i),k(r,C,[0,1.72,0])});function F(X,R,Z,D,_=1,B=l,i=0){let r=Math.ceil([96,72,48,36][f]*B/l),C=(g,Y)=>{let j=R+[0,Z*.13,Z*.13,0][Y],P=X+Z*[-.5,-.35,.35,.5][Y];return[a(g)*j,P*a(D)-j*e(g)*e(D),P*e(D)+j*e(g)*a(D),g,Y/3]};for(let g=0;g<r;g++)for(let Y=0;Y<3;Y++){let j=i+B*g/r,P=i+B*(g+1)/r;u(C(j,Y),C(P,Y),C(P,Y+1),C(j,Y+1),_)}}F(.22,.965,.16,0),F(.313,.966,.032,0,2),F(.123,.966,.032,0,2),F(.07,.908,.063,0),b(10,(X,R,Z)=>{let D=Z%2===0,_=x(X,.97,.18),B=x(X,D?1.13:1,D?.99:.67),i=x(X,1.093,.393),r=x(X-.131,.968,.34),C=x(X+.131,.968,.34);for(let j of[C,r])k(_,i,j,1),k(j,i,B,1);k(r,C,x(X,.953,-.15),1);for(let j=0;j<4;j++){let P=X+j*.5*o,V=P+.5*o,$=B[1],q=L=>[B[0]+.069*a(L),$,B[2]+.069*e(L)];k(q(P),q(V),[B[0],$+.13,B[2]],3),k(q(P),q(V),[B[0],$-.09,B[2]],3)}let g=(j,P)=>x(X+(R-X)*j,.98+.021*e(o*j),.335+.29*(1-e(o*j))+P),Y=p?12:6;for(let j=0;j<Y;j++)u(g(j/Y,0),g(j/Y,.036),g((j+1)/Y,.036),g((j+1)/Y,0),2);if(D){let j=x(X,.552,-.65);for(let P of[-1,1]){let V=x(X+.13*P,.834,-.19);k(_,V,x(X,.916,-.22),1),k(j,V,x(X,.916,-.22),1)}}});for(let X=0;X<2;X++){let R=X?.94:-.94,Z=X?o*.14:o*1.06;F(.01,1.55,.064,R,4,o*1.59,Z),p&&F(.01,1.62,.023,R,4,o*1.47,Z+.12)}let z=new vt.BufferGeometry;z.setAttribute("position",new vt.Float32BufferAttribute(T,3)),z.setAttribute("finish",new vt.Float32BufferAttribute(m,3)),z.setAttribute("edge",new vt.Float32BufferAttribute(A,2));let O=v("Lapped crystal and filigree",z,`
    attribute vec3 finish;attribute vec2 edge;
    varying vec3 q,eye,coords;
    varying vec2 bary;
    void main(){
      vec3 p=position;
      if(finish.x>.5){
        float a=finish.x>3.5?-1.31*t+.023*sin(3.*t):-.37*t;
        p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
        p*=1.+(1.-lock)*.17;
        if(finish.x<3.5)p.y+=.67*(1.-lock);
      }
      coords=finish;
      bary=edge;
      q=p;
      vec4 v=modelViewMatrix*vec4(p,1.);
      eye=normalize(-v.xyz)*mat3(modelViewMatrix);
      gl_Position=projectionMatrix*v;
    }
  `,`
    varying vec3 q,eye,coords;
    varying vec2 bary;
    vec3 sky(vec3 d){
      float y=d.y*.5+.5;
      float goldCut=exp(-abs(.56*d.x+d.y+.27)*36.);
      float stripe=exp(-abs(.94*d.z+.41*d.y-.21)*14.);
      float skylight=pow(sat(dot(normalize(vec3(-.64,.74,-.31)),d)),19.);
      return mix(ink*.28,amethyst*.62,y*y)+ice*(stripe*.87+skylight*1.3)+honey*goldCut;
    }
    // Intersect a decagonal bicone analytically. The exit and reflected
    // directions sample a studio light field at three wavelengths.
    vec3 trace(vec3 v,vec3 n){
      vec3 p=q*.978;
      vec3 d=refract(-v,n,.613);
      vec3 color=vec3(0.);
      float amount=.79;
      for(int pass=0;pass<3;pass++){
        if(pass>0&&lod>1.)break;
        float dist=20.;
        vec3 hit=vec3(0.,1.,0.);
        for(int i=0;i<10;i++){
          float a=(float(i)+.5)*.62831853;
          vec3 plane=vec3(cos(a),-.465,sin(a));
          float denominator=dot(plane,d);
          if(denominator>.0001){
            float stepLen=(.755-dot(plane,p))/denominator;
            if(stepLen>.0001&&stepLen<dist){dist=stepLen;hit=plane;}
          }
          plane.y=.477;
          denominator=dot(plane,d);
          if(denominator>.0001){
            float stepLen=(.952-dot(plane,p))/denominator;
            if(stepLen>.0001&&stepLen<dist){dist=stepLen;hit=plane;}
          }
        }
        hit=normalize(hit);
        dist=min(dist,2.1);
        p+=d*dist;
        float caustic=exp(-7.*length(p.xz-.11*polar(p.y*4.+t)));
        vec3 exitRay=reflect(d,hit);
        vec3 split=vec3(sky(exitRay+.054*hit).r,sky(exitRay).g,sky(exitRay-.068*hit).b);
        vec3 refraction=refract(d,-hit,1.61);
        if(dot(refraction,refraction)>.1)split+=sky(refraction)*.51;
        color+=amount*(split+caustic*mix(ice,honey,.51)*power*2.7)*exp(-vec3(.32,.44,.11)*dist);
        amount*=.47;
        p*=.991;
        d=exitRay;
      }
      return color;
    }
    void main(){
      vec3 n=normalize(cross(dFdx(q),dFdy(q)));
      vec3 v=normalize(eye);
      if(dot(n,v)<0.)n=-n;
      vec3 refl=reflect(-v,n),L=normalize(vec3(-.58,.81,.39));
      float fres=pow(1.-sat(dot(v,n)),3.);
      float hot=pow(sat(dot(refl,L)),45.);
      float border=min(min(bary.x,bary.y),1.-bary.x-bary.y);
      float rim=1.-smoothstep(.0,max(.001,1.1*fwidth(border)),border);
      vec3 col;
      if(coords.x<.5){
        vec3 interior=trace(v,n);
        float beam=exp(-abs(q.x)*9.)*exp(-q.z*q.z*.8);
        float f=1.-smoothstep(.47,1.47,abs(q.y));
        col=mix(ink*.41+interior*(.39+.61*power),sky(refl),.083+.49*fres);
        col+=mix(ice,amethyst,.61)*(.079+fres*.32+beam*power*f*.51)+honey*(hot+rim*.21);
        vec2 prismUV=vec2(q.x*.74+q.z,q.y)+refl.xy*.57;
        float vein=abs(sin(17.*prismUV.x+11.*prismUV.y+3.*cloud(prismUV*6.+.26*t)));
        float facet=pow(sat(.48+.52*sin(5.*refl.x+2.6*refl.y+1.1*t)),3.);
        col*=.38+.59*facet;
        col+=mix(ice,honey,facet)*pow(1.-vein,13.)*.32*power;
        float aurora=exp(-abs(q.y-.49*q.x+.33+.12*sin(t*4.))*16.);
        col+=mix(amethyst,ice,facet)*aurora*power*.46;
        col+=pow(sat(dot(v,normalize(vec3(.17,-q.y,.61)))),22.)*power*ice*.23;
        if(styleId==3.)col=mix(col,ink,.68*rim);
      }else{
        float row=coords.z;
        float groove=abs(fract(coords.y*10.1859)-.5);
        float etch=1.-smoothstep(.018,.074,abs(groove-.32*abs(row-.51)*2.));
        float bar=pow(sat(.5+.5*cos(refl.x*12.+refl.z*7.-t*.71)),7.);
        float bright=pow(sat(refl.y*.5+.5),2.);
        vec3 alloy=mix(gold,honey,.16);
        col=alloy*(.23+.46*sat(dot(n,L))+.52*bright+bar*.36)+vec3(1.,.76,.45)*(hot+fres*.22);
        if(coords.x>1.5)col+=gold*.33;
        if(coords.x>2.5&&coords.x<3.5)col=ice*(.37+fres+.39*power)+amethyst*.69+hot;
        if(coords.x<1.5&&row>.29&&row<.71)col*=1.-.77*etch;
      }
      col+=flare*.19*mix(ice,honey,.41);
      gl_FragColor=vec4(grade(col),life);FINAL
    }
  `,6,!0);function ie(X,R=1,Z=1){let D=new vt.InstancedBufferGeometry().copy(new vt.PlaneGeometry(2,2,R,Z));return D.instanceCount=X,D.setAttribute("layer",new vt.InstancedBufferAttribute(Float32Array.from({length:X},(_,B)=>B),1)),D}let ae=`
    float unfold(float id){
      float delay=.084*abs(id-2.5);
      return smoothstep(1.86+delay,2.52+delay,t);
    }
    float released(float id){
      float delay=.061*abs(id-2.5);
      float p=sat((t-3.23-delay)/.58);
      return p*p;
    }
    vec3 blade(float id,float f,float x){
      float side=id<3.?-1.:1.;
      float row=abs(id-2.5)-.5;
      float g=unfold(id),fly=released(id);
      float angle=(.91-.525*row)*g+.72*(1.-g)+.034*sin(t*3.+row*2.);
      float bow=sin(3.14159*f);
      float width=(.19+.078*bow)*smoothstep(.0,.11,f)*(1.-pow(f,2.25));
      float dist=.78+(2.98+.27*row)*f*g+6.6*fly;
      float y=.17*row-.14-.51*bow*g+width*x;
      float z=1.-abs(x);
      float bevel=.17*z+.04*smoothstep(.72,.79,abs(x))-.058*smoothstep(.8,1.,abs(x));
      float depth=.38-.35*row+sin(f*3.14)*.23+.46*f*g+1.79*fly;
      vec2 xy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*vec2(dist,y);
      return vec3(side*xy.x,h+.22+xy.y,depth+bevel*sin(f*3.14159));
    }
  `;v("Spectral fluted blades",ie(6,[40,34,26,18][f],p?16:8),ae+`
    attribute float layer;
    varying vec4 data;
    varying vec3 view;
    void main(){
      float f=uv.x,s=position.y,g=unfold(layer);
      vec3 p=blade(layer,f,s);
      vec4 mv=modelViewMatrix*vec4(p,1.);
      view=mv.xyz;
      data=vec4(f,s,layer,g*(1.-smoothstep(.58,1.,released(layer))));
      gl_Position=projectionMatrix*mv;
    }
  `,`
    varying vec4 data;varying vec3 view;
    void main(){
      float f=data.x,s=data.y,x=abs(s);
      if(data.w<.008)discard;
      vec3 n=normalize(cross(dFdx(view),dFdy(view)));
      vec3 v=normalize(-view);
      vec3 reflection=reflect(-v,n);
      float angle=reflection.y*.78+reflection.x;
      float caustic=pow(abs(sin(angle*3.9-2.1*f+t*.82)),9.);
      float fres=pow(1.-abs(dot(n,v)),2.);
      float edge=smoothstep(.81,.9,x);
      float cut=smoothstep(.51,.68,x)*(1.-smoothstep(.79,.82,x));
      float wave=sin(f*57.+4.*sin(4.2*f-2.4*t)+7.*s);
      float catchLight=pow(sat(.48+.52*wave),7.);
      float spine=exp(-19.*x);
      vec3 dye=palette(data.z);
      float v0=.087+.65*sat(.5+.5*angle)+.59*caustic+.37*catchLight;
      vec3 col=dye*(v0+fres*.54+edge*.43);
      col+=mix(dye,vec3(1.),.37)*(spine*.92+edge*1.07+cut*.53+.21*caustic);
      float guard=abs(f-.16-.057*x);
      float stripe=exp(-182.*guard)+exp(-183.*abs(guard-.031));
      float engraving=exp(-42.*abs(x-.24*abs(sin(f*52.))))*step(f,.52);
      col+=gold*(stripe+engraving*.74);
      gl_FragColor=vec4(grade(col),data.w*life*(.81+.16*x));FINAL
    }
  `,7,!0),v("Dispersed light sheets",ie(18,[44,36,22,18][f]),ae+`
    attribute float layer;
    varying vec4 line;
    void main(){
      float id=mod(layer,6.),row=floor(layer/6.);
      float f=uv.x,g=unfold(id);
      float width=row<.5?.71:row<1.5?.108:.053;
      float offset=row<.5?0.:row<1.5?.31:-.29;
      vec3 p=blade(id,f,0.);
      vec2 d=(mat3(modelViewMatrix)*(blade(id,f+.003,0.)-p)).xy;
      d/=max(.001,length(d));
      vec4 mv=modelViewMatrix*vec4(p,1.);
      float spread=sin(f*3.14159);
      float size=length(modelViewMatrix[0].xyz);
      float s=position.y;
      mv.xy+=vec2(-d.y,d.x)*(width*s+offset+.054*sin(11.*f+t*4.+id))*size*spread;
      line=vec4(f,s,layer,g*(1.-released(id)));
      gl_Position=projectionMatrix*mv;
    }
  `,`
    varying vec4 line;
    void main(){
      float id=mod(line.z,6.),row=floor(line.z/6.);
      float blend=pow(max(0.,1.-abs(line.y)),2.);
      float fog=cloud(vec2(line.x*8.-t*2.,line.y*3.+t));
      float a=blend*line.w*sin(line.x*3.14159)*(.25+.55*fog);
      vec3 c=palette(id);
      if(row>.5)c=mix(c,vec3(1.),.24)*1.3;
      gl_FragColor=vec4(grade(c),a*life);FINAL
    }
  `,9),v("Light column",ie(13,p?52:24),`
    attribute float layer;
    varying vec4 beam;
    void main(){
      float f=uv.x,s=position.y;
      float angle=layer*1.963+f*7.-t*4.31;
      float drift=.19*smoothstep(.27,1.,f)+.12*sin(f*3.14159);
      float k=mod(layer,3.);
      float coating=layer<.5?.69:layer<1.5?.135:.031;
      vec3 p=vec3(0.,.081+f*(h-.55)*smoothstep(.38,1.26,t),.0);
      if(layer>1.5)p.xz+=polar(angle)*drift*(.46+.41*k);
      if(layer>6.5){
        float id=layer-7.,side=id<3.?-1.:1.;
        float row=abs(id-2.5)-.5;
        p=vec3(side*(.55+f*.79),h-.29+f*(1.46-row*.43),.42);
        coating=.076;
      }
      vec4 mv=modelViewMatrix*vec4(p,1.);
      mv.x+=s*coating*length(modelViewMatrix[0].xyz);
      gl_Position=projectionMatrix*mv;
      beam=vec4(f,s,layer,coating);
    }
  `,`
    varying vec4 beam;
    void main(){
      float f=beam.x,s=beam.y;
      float gas=cloud(vec2(7.*s+sin(t*3.),f*17.-t*6.));
      float d=abs(s);
      float a=pow(max(0.,1.-d),2.);
      vec3 c=mix(amethyst,ice,.41);
      float amount=smoothstep(.2,1.1,t)*(1.-smoothstep(3.52,4.07,t));
      if(beam.z<.5){a*=.54*gas;}
      else if(beam.z<1.5)c=mix(honey,ice,.42)*2.1;
      else if(beam.z<6.5)c=mix(honey,ice,gas);
      else{c=palette(beam.z-7.);amount=openFan*(1.-smoothstep(3.26,3.55,t));a*=sin(f*3.14159);}
      gl_FragColor=vec4(grade(c),life*a*amount*(.68+gas*.32));FINAL
    }
  `,8),v("Aperture haze",ie(6),`
    attribute float layer;
    varying vec3 q;
    void main(){
      vec3 p=vec3(0.,h,-.65);
      vec2 extent=vec2(2.93,2.72);
      if(layer==1.){p=vec3(0.,h-1.42,.51);extent=vec2(1.41);}
      if(layer==2.){p=vec3(0.,h+.22,1.06);extent=vec2(2.56,.087);}
      if(layer==3.){p=vec3(0.,h+1.37,.32);extent=vec2(.78);}
      if(layer==4.){p=vec3(0.,.17,.52);extent=vec2(1.48,.24);}
      if(layer==5.){p=vec3(0.,h,.84);extent=vec2(.97+burst*3.69);}
      vec4 mv=modelViewMatrix*vec4(p,1.);
      mv.xy+=position.xy*extent*length(modelViewMatrix[0].xyz);
      q=vec3(position.xy,layer);
      gl_Position=projectionMatrix*mv;
    }
  `,`
    varying vec3 q;
    void main(){
      float d=length(q.xy),a=atan(q.y,q.x+.00001);
      if(d>1.) discard;
      float v=pow(max(0.,1.-d),2.);
      vec3 col=amethyst;
      if(q.z<.5){
        float shaft=cloud(vec2(cos(a),sin(a))*4.+t*.73);
        col=mix(ice,amethyst,.77)*(.51+shaft*.63);
        v+=exp(-abs(d-.74)*84.)*.36*lock;
        v+=exp(-abs(d-.78)*166.)*.54*lock*pow(abs(sin(a*32.-t)),5.);
      }else if(q.z<1.5){
        col=mix(ice,honey,.56);
        v*=power*(.51+1.13*exp(-d*11.))+flare;
      }else if(q.z<2.5){
        col=honey;
        v*=.28*lock+flare*.65;
      }else if(q.z<3.5){
        col=ice;
        v*=.37+flare;
      }else if(q.z<4.5){
        col=mix(ice,amethyst,.72);
        v*=.84;
      }else{
        col=mix(ice,amethyst,.55);
        v=exp(-abs(d-.91)*31.)*burst*(1.-burst)*2.6+v*flare*.38;
      }
      gl_FragColor=vec4(grade(col),v*life);FINAL
    }
  `,10),v("Focal plane",new vt.PlaneGeometry(2,2),`
    varying vec2 q;
    void main(){
      q=position.xy;
      vec3 p=vec3(q.x*3.1,.088,q.y*3.1);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }
  `,`
    varying vec2 q;
    void main(){
      float r=length(q),a=atan(q.y,q.x+.00001);
      float d=r*(1.46-.49*lock);
      float ring=exp(-abs(d-.54)*152.)+exp(-abs(d-.48)*166.);
      float writing=pow(abs(sin(a*32.-t)),8.)*exp(-abs(d-.51)*94.);
      float wake=exp(-abs(r-.92*burst)*72.)*(1.-burst);
      float alpha=ring*.68+writing+.41*exp(-r*4.2)+wake;
      gl_FragColor=vec4(grade(mix(amethyst,honey,.57)),alpha*life);FINAL
    }
  `,4);let N=Math.max(54,Math.round((t.density??1)*[1250,919,566,324][f])),W=ie(N),U=t.seed??2733,E=()=>(U=Math.imul(U,1664525)+1013904223>>>0)/4294967296;W.setAttribute("particle",new vt.InstancedBufferAttribute(Float32Array.from({length:4*N},E),4)),v("Prismatic dust",W,ae+`
    attribute vec4 particle;
    varying vec4 mist;
    varying vec3 color;
    void main(){
      vec4 v=particle;
      float age=fract(v.x+t*(.16+.26*v.z));
      float a=v.y*TAU+t*.74;
      vec3 p,vel;
      float strength=sin(age*3.14159);
      float size=.003+pow(v.z,3.)*.017;
      float glow=0.;
      color=mix(ice,honey,v.w);
      if(v.w<.33){
        float rad=(.47+2.42*v.x)*(.68+.33*sin(age*3.14159));
        p=vec3(rad*cos(a),age*4.67,rad*sin(a));
        vel=vec3(-sin(a),1.4,cos(a));
        glow=step(.93,v.z);
      }else if(v.w<.71){
        float id=floor(v.y*6.);
        p=blade(id,age,(v.x-.5)*3.1);
        p+=vec3(cos(a),sin(a),v.z)*(.12+.46*v.z);
        vel=p-vec3(0.,h,0.);
        strength*=unfold(id)*(1.-released(id));
        color=palette(id)*1.69;
      }else{
        float impact=v.x>.42?3.9:1.26;
        age=sat((t-impact-.15*v.z)/(1.31+v.z*.24));
        vec3 dir=vec3(cos(a),sin(a),v.z-.56);
        float speed=1.61+v.y*2.9;
        p=vec3(0.,h,0.)+dir*(.66+age*speed);
        p.y+=1.36*age-3.91*age*age;
        vel=dir*speed+vec3(0.,1.36-7.82*age,0.);
        strength=smoothstep(.0,.08,age)*(1.-smoothstep(.2,1.,age));
        size*=1.51;
      }
      p.xz+=wind*.19*age*age+noiseLevel*.096*sin(vec2(v.y,v.z)*57.+t*3.);
      vec4 mv=modelViewMatrix*vec4(p,1.);
      vec2 d=(mat3(modelViewMatrix)*vel).xy;d/=max(.001,length(d));
      float scale=length(modelViewMatrix[0].xyz);
      mv.xy+=(d*position.x*mix(2.24,1.,glow)+vec2(-d.y,d.x)*position.y)*size*scale*(1.+3.*glow);
      gl_Position=projectionMatrix*mv;
      mist=vec4(position.xy,strength*smoothstep(.0,.21,p.y),glow);
    }
  `,`
    varying vec4 mist;varying vec3 color;
    void main(){
      float d=length(mist.xy);
      if(d>1.)discard;
      float ray=min(abs(mist.x),abs(mist.y));
      float a=mix(exp(-3.2*d*d),exp(-5.*d)+exp(-23.*ray-2.7*d),mist.w);
      gl_FragColor=vec4(grade(color)*1.94,a*mist.z*life);FINAL
    }
  `,11);let oe=vt.MathUtils.smoothstep;return(X,R=0,Z=0,D)=>{let _=X*5.2/(t.duration||5.2),B=(fe,y)=>oe(_,fe,y),i=B(.02,.84),r=B(4.21,5.13),C=B(1.16,1.42),g=C*(1-B(3.88,4.52)),Y=1.16+1.24*i+.109*e(_*2.24)+.19*C-.66*r,j=(fe,y)=>Math.exp(-((_-fe)**2)/(y*y)),P=.13+.87*i-.76*r+.072*j(1.37,.19);G.wind.value.set(R,Z),G.life.value=B(.01,.4)*(1-B(4.38,5.19)),G.t.value=_,G.h.value=Y,G.lock.value=B(.81,1.72),G.power.value=g,G.openFan.value=B(1.69,2.4),G.burst.value=B(3.88,4.98),G.flare.value=j(1.26,.15)+.37*j(1.72,.1)+.67*j(3.9,.18);let{arc:V,hor:$,flare:q,ribbon:L,seed:le}=D,ee=B(.63,1.26)*(1-B(1.98,2.77)),ne=B(3.9,4.76),ue=[0,Y,0];for(let fe=0;fe<6;fe++){let y=fe*l/6+le*.12+.51*_;L(I=>$([0,.12,0],(1-I)*1.36+.39,y+I*4.18,I*Y),.107*ee,3.56,_+fe),L(I=>$(ue,.39+I*3.91*ne,y+.31*I,e(I*4+fe)*ne*1.3),.19*e(ne*o),2.8,_+fe)}for(let[fe,y]of[[1.26,1.37],[3.9,2.33]]){let I=B(fe,fe+.87);q(ue,2.43,j(fe,.13)),V([0,.14,0],.62+y*I,0,l,.126,e(I*o),o/2)}O.position.y=Y,O.rotation.set(.078*a(_*2.3),_*.72+i*1.41+B(3.4,4.91)*1.82,.095*e(_*1.89)),O.scale.setScalar(P)}}import*as dt from"three";import*as Sa from"three";function pr(s,t){Object.assign(t,{age:{value:-1},strength:{value:0},radius:{value:1},grain:{value:0}});let e=new Sa.ShaderMaterial({uniforms:t,transparent:!0,side:Sa.DoubleSide,forceSinglePass:!0,depthWrite:!1,vertexShader:`
      varying vec2 ground;
      void main(){
        ground=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,.078,position.y,1.);
      }`,fragmentShader:`
      uniform vec3 spark,low,gold,shine;
      uniform float now,phase,age,strength,life,radius,grain;
      varying vec2 ground;
      float hash(vec2 p){return fract(sin(dot(p,vec2(13.71,79.7)))*4356.72);}
      float dust(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=ground-spark.xz;
        float r=length(p),a=atan(p.y,p.x+.00001);
        float n=dust(p*3.+grain)*.65+dust(p*8.)*.26+dust(p*24.)*.09;
        float z=clamp(age,0.,1.4);
        float wave=(1.-exp(-3.3*z))*radius*1.72;
        float dist=r+.23*(n-.5)+.086*sin(a*7.+grain)+.04*sin(17.*a+z*4.)-wave;
        float far=1.-smoothstep(.21,1.3,z);
        float roll=exp(-abs(dist)*6.)*(.25+.75*n);
        float edge=exp(-abs(dist)*31.)*smoothstep(.23,.72,n);
        float pressure=strength*smoothstep(.0,.038,z)*far;
        float rays=pow(abs(sin(a*19.+grain+3.*n)),6.)*exp(-abs(dist+.33)*2.1);
        float bounce=exp(-r*r*.74)*(.3+.23*sin(now*2.)+.54*n);
        float shade=exp(-dot(ground,ground)*.29)*.64;
        vec3 col=low*.027+gold*bounce*.42;
        col+=pressure*(gold*(1.22*roll+rays)+shine*edge);
        float alpha=shade+.28*bounce+pressure*(roll+edge+rays);
        gl_FragColor=vec4(col,life*min(.92,alpha)*(1.-smoothstep(4.8,6.,length(ground))));
        #include <colorspace_fragment>
      }`}),a=new Sa.Mesh(new Sa.PlaneGeometry(12,12),e);a.name="Vault \xB7 ground response",a.frustumCulled=!1,a.renderOrder=1,s.add(a)}function dr({uni:s,random:t,sub:e,hor:a,polar:o,flare:l,stroke:f,line:p,tube:c,each:d,detail:n,k:h},w,G,M,v){let T=v==="cut",m=v==="quake"||v==="blast",A=v==="splash"||v==="wave",S=m?1.26:A?.91:T?.83:.68;if(s.spark.value.set(...w),s.age.value=G,s.strength.value=S,s.radius.value=M,G<0||G>1.5)return;let{min:k,max:u,sin:x,cos:b,exp:F,PI:z}=Math,O=(U,E,oe)=>Sa.MathUtils.smoothstep(U,E,oe),ie=F(-G*6.4),ae=1-F(-G*4.31),N=1-O(G,.14,1.13),W=(t(83)-.5)*.81;l(w,M*(1.32+ae)*S,1.75*ie);for(let U of[-1,1]){let E=W+(U<0?z:0);f(9,.16*ie,1.16,oe=>o(w,M*oe*(.4+1.23*ae),E),.93)}if(N){d(n?31:15,(U,E)=>{let oe=t(E*3),X=t(E+113),R=.39+X*.71,Z=k(1,u(0,(G-.096*oe)/R));if(!Z||Z===1)return;let D=T?W+z*(E%2)+.84*(oe-.5):U+.32*oe,_=M*(.59+1.41*oe)*S,B=.18+X*X*(A?2.16:m?1.94:.87),i=g=>{let Y=_*g,j=T?o(w,Y,D,.91*g*(X-.5)):a(w,Y,D+.13*g);return j[1]=u(.085,j[1]+4*g*(1-g)*B-w[1]*g*g),j},r=i(Z),C=i(u(0,Z-.06));if(p(C,r,.025+X*.04,N*(1-Z)*1.48),E%3===0&&l(r,.24*(1-Z),.82),m||A){let g=(.021+oe*.067)*(1-O(Z,.7,1));c(r,e(r,g*b(Z*21),g*(.84+x(Z*27)),g),g,g*.37,A?1.45:.34,5,Z*17)}});for(let U=0;U<5;U++){let E=1.257*U+W,oe=t(U+79),X=M*ae;f(22,(.13+.14*oe)*N,.87*N,R=>{let Z=E+R*(.62+oe*.71),D=X*(1+.18*oe+.053*x(13*Z+h+.8*G));return T?o(w,D,Z,.43*x(Z*2)):a(w,D,Z,.28*x(3*Z)*ae+.24*N)},.97)}}}function hr(s,t){let{sin:e,min:a,max:o}=Math,l=2*Math.PI,f=t.variant??0,p=t.style==="cinematic",c=t.style==="toon",d=t.style==="stylized",n=t.style==="natural",h=o(0,a(3,t.lod|0)),w=[52,38,26,18][h],G=h<2,M=t.density??1,v=j=>({value:j}),[T,m,A]=t.colors.map(j=>new dt.Color(j)),S={low:v(T),gold:v(m),shine:v(A),now:v(0),periodic:v(t.loop?1:0),phase:v(0),life:v(1),spark:v(new dt.Vector3),force:v(new dt.Vector2),noise:v(t.turbulence??1),mode:v(c?3:d?2:n?1:0)};pr(s,S);let k=`
    uniform vec3 low,gold,shine,spark;
    uniform vec2 force;
    uniform float now,age,strength,periodic,phase,life,noise,mode;
    float sat(float x){return clamp(x,0.,1.);}
    float hash(float a){return fract(sin(a*137.21+94.27)*6210.53);}
    vec3 tint(float v){return mix(mix(low,gold,smoothstep(.01,.57,v)),shine,smoothstep(.47,1.12,v));}
  `;function u(j,P,V,$,q=!1){let L=new dt.ShaderMaterial({uniforms:S,transparent:!0,side:dt.DoubleSide,forceSinglePass:!0,depthWrite:$===5,blending:q?dt.AdditiveBlending:dt.NormalBlending,vertexShader:k+P,fragmentShader:k+V.replace("FINAL",`
#include <colorspace_fragment>
`)}),le=new dt.Mesh(j,L);return le.name="Vault \xB7 "+($===11?"sparks":$===8?"filigree":$===4?"halo":j===b?"relief":"globe"),s.add(le),le.renderOrder=$,le.frustumCulled=!1,le}let x=new dt.BufferGeometry,b=new dt.BufferGeometry,F=[8704,7168,6144,5632][h],z=(f===48?[65536,51072,26880,20736]:[45312,38912,26368,23808])[h],O=new Float32Array(F*6),ie=new Float32Array(F*6),ae=new Float32Array(F*8),N=new Uint16Array(F*6),W=new Float32Array(z*3),U=new Float32Array(z*2);function E(j,P,V,$){j.setAttribute(P,new dt.BufferAttribute(V,$).setUsage(dt.DynamicDrawUsage))}E(x,"position",O,3),E(x,"tangent3",ie,3),E(x,"amount",ae,4),E(b,"position",W,3),E(b,"shading",U,2);for(let j=0;j<F;j++){let P=2*j;N.set([P,P+1,P+2,P+2,P+1,P+3],6*j)}x.setIndex(new dt.BufferAttribute(N,1));let oe=u(x,`
    attribute vec3 tangent3; attribute vec4 amount; varying vec4 style;
    void main(){
      vec4 mv=modelViewMatrix*vec4(position,1.);
      vec2 dir=(mat3(modelViewMatrix)*tangent3).xy;
      vec2 normal=vec2(-dir.y,dir.x)/max(.00001,length(dir));
      bool flare=amount.w<0.;
      float width=amount.y*(flare?1.:(mode==3.?1.18:mode==2.?1.48:mode==1.?.64:1.));
      mv.xy+=normal*width*length(modelViewMatrix[0].xyz);
      style=amount;
      gl_Position=projectionMatrix*mv;
    }
  `,`
    varying vec4 style;
    void main(){
      float d=abs(style.x),s=style.z,f=style.w;
      float wiggle=.5+.5*sin(s*36.-now*4.+3.*sin(s*16.+now*3.));
      float ripple=.5+.5*sin(s*161.+now*10.)*noise;
      float w=clamp(d+.076*wiggle+.047*ripple,.0,1.);
      float intensity=exp(-5.3*w*w);
      float a=pow(max(0.,1.-d),1.2);
      float v=.58+intensity*.39+.13*wiggle;
      vec3 col=tint(v)*(1.26+intensity*1.63);
      if(mode==0.){col+=shine*exp(-d*39.)*2.14; a*=.75+.23*ripple;}
      if(mode==1.){col=mix(low,col,.48);a*=.64+.32*wiggle;}
      if(mode==2.){a*=.73+.27*cos(d*14.+s*7.);col+=tint(.46)*.51;}
      if(mode==3.){a=step(d,.53);col=mix(gold,shine,step(d,.17));}
      if(f<0.){
        float rad=length(vec2(style.x,2.*s-1.));
        a=pow(max(0.,1.-rad),3.)+.18*exp(-abs(2.*s-1.)*80.-abs(style.x)*3.2);
        col=mix(gold,shine,exp(-8.*rad))*(.47+2.7*exp(-rad*14.));
        if(mode==3.)a=floor(a*4.)*.25;
      }
      a*=abs(f)*life*.88;
      if(a<.002) discard;
      gl_FragColor=vec4(col,min(1.,a));FINAL
    }
  `,8,!0),X=u(b,`
    attribute vec2 shading; varying vec3 local,view; varying vec2 tone;
    void main(){local=position;vec4 p=modelViewMatrix*vec4(position,1.);view=p.xyz;tone=shading;gl_Position=projectionMatrix*p;}
  `,`
    varying vec3 local,view;varying vec2 tone;
    void main(){
      float a=tone.y*life;
      if(a<.012)discard;
      vec3 n=normalize(cross(dFdx(view),dFdy(view))+vec3(0.,0.,.0000001));
      vec3 v=normalize(-view),l=normalize(vec3(-.53,.81,.65));
      float rim=pow(1.-sat(dot(v,n)),2.);
      float broad=pow(sat(dot(normalize(v+l),n)),14.);
      float hot=pow(sat(dot(reflect(-l,n),v)),44.);
      float engrave=smoothstep(.88,.96,sin(local.y*97.+sin(local.x*32.)+9.*local.z));
      float br=.19+.26*dot(n,l)+tone.x*.5+.14*broad;
      if(mode==3.)br=floor(br*3.)/3.;
      vec3 col=tint(br)*(.36+.83*tone.x)+shine*(hot*1.8+broad*.2+rim*.27);
      if(mode==0.)col+=gold*(engrave*.05+rim*.16);
      // Faceted enamel and relief pick up a moving strip of sky and the
      // light from the actual collision. The back face stays in shadow.
      vec3 r=reflect(-v,n);
      float strip=pow(sat(.5+.5*cos(r.x*5.+r.y*8.+.33*sin(now))),14.);
      float reflection=.11+.69*smoothstep(-.46,.83,r.y)+.41*strip;
      float pointLight=exp(-length(local-spark)*1.44)*strength*exp(-abs(age)*5.);
      if(tone.x>1.){
        float glass=pow(sat(.5+.5*sin(r.x*6.-r.y*3.+tone.x*7.+local.y*1.6)),4.);
        col=mix(low*.27,gold,.19+.48*glass+.23*rim);
        col+=shine*(.82*strip+.36*rim+hot+.17*broad)+gold*pointLight;
        if(tone.x>1.8){
          float ridge=sin(14.*local.y+7.*local.x+3.*sin(4.*local.z+now));
          col+=gold*(.18+smoothstep(.82,.99,ridge)*.29)+shine*(.33*rim+.18*strip);
          a*=.54+.29*rim;
        }
      }else if(tone.x>=0.&&mode!=3.){
        vec3 alloy=mix(low*.28,gold*.59,clamp(tone.x,.0,1.));
        col=mix(col*.5,alloy*reflection,.53)+shine*(.39*strip+.074*broad+.23*rim+.93*hot);
        col+=gold*(.27*rim+.081*engrave+pointLight)+shine*.12*pointLight;
      }
      if(mode==1.)col*=.72+.1*engrave;
      if(mode==2.)col=mix(col,tint(tone.x),.43);
      if(mode==3.)col=mix(col,low*.15,step(.49,rim));
      if(tone.x<0.){
        float polish=-tone.x;
        vec3 steel=mix(vec3(.09,.134,.18),shine*.48+vec3(.39,.425,.51),polish);
        vec3 reflection=reflect(-v,n);
        float sky=smoothstep(-.31,.53,reflection.y);
        float band=pow(abs(sin(reflection.x*4.+reflection.y*1.6+now*.5)),17.);
        float pattern=sin(local.y*52.+8.*sin(local.x*6.+local.y*4.)+sin(local.x*31.+local.z*5.));
        col=steel*(.11+sky*.27+polish*.21+polish*band*.5+.019*pattern)+hot*shine+rim*gold*.24;
        col=mix(col,low,.11);
        if(mode==3.)col=floor(col*8.)/8.;
      } else col*=.74;
      gl_FragColor=vec4(col,a); FINAL
    }
  `,5);if(G){let j=u(b,`
      varying float shade;
      void main(){
        float height=max(0.,position.y);
        vec2 p=position.xz+height*vec2(.31,-.23);
        shade=.21*exp(-height*.64);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p.x,.083,p.y,1.);
      }
    `,`
      varying float shade;
      void main(){gl_FragColor=vec4(.001,.002,.006,life*shade);FINAL}
    `,2);j.name="Vault \xB7 projected shadow"}let R=new dt.InstancedBufferGeometry().copy(new dt.PlaneGeometry(2,2)),Z=Math.max(42,Math.round((p?418:c?117:243)*M)),D=t.seed??2701,_=()=>(D=Math.imul(D,1664525)+1013904223>>>0)/4294967296;R.instanceCount=Z,R.setAttribute("props",new dt.InstancedBufferAttribute(Float32Array.from({length:4*Z},_),4)),u(R,`
    attribute vec4 props;
    varying vec2 coord;varying vec2 light;
    void main(){
      float x=props.x,y=props.y,z=props.z,w=props.w;
      float eventAge=age;float particleAge=fract(x+mix(now*(.16+.29*z),phase*(1.+floor(z*2.)),periodic));
      vec3 p,vel;
      float a=6.283*y+particleAge*(1.9+z)+now*mix(.4,1.,periodic);
      float rad=(.33+1.97*w)*(.7+.43*sin(particleAge*3.14));
      float f=sin(particleAge*3.14159);
      float width=.004+.018*pow(w,3.);
      if(z<.71&&strength>.01){
        particleAge=sat((eventAge-.081*x)/(.74+.47*z));
        a=6.2831853*y;
        vec3 axis=vec3(cos(a),sin(a),z*2.-.56);
        float speed=(.91+2.88*w)*strength;
        p=spark+axis*speed*particleAge+vec3(0.,2.31*particleAge-3.98*particleAge*particleAge,0.);
        vel=axis*speed+vec3(0.,2.31-7.96*particleAge,0.);
        f=smoothstep(.0,.08,particleAge)*(1.-smoothstep(.15,.98,particleAge));
        p.y=max(.092,p.y);width*=1.33;
      }else{
        p=vec3(rad*cos(a),.12+4.71*particleAge,rad*sin(a))+.36*vec3(spark.x,0.,spark.z);f*=.54;
        vel=vec3(-rad*sin(a),1.7,rad*cos(a));
      }
      p.xz+=force*particleAge*particleAge*.13+noise*.048*vec2(sin(now*4.+y*29.),cos(x*79.+now*5.));
      vec4 mv=modelViewMatrix*vec4(p,1.);
      vec2 dir=(mat3(modelViewMatrix)*vel).xy;dir/=max(.01,length(dir));
      mv.xy+=(dir*position.y*(mode==3.?1.4:2.2+x*2.5)+vec2(-dir.y,dir.x)*position.x)*width*length(modelViewMatrix[0].xyz)*(mode==3.?2.:1.);
      gl_Position=projectionMatrix*mv;
      coord=position.xy;light=vec2(f,.36+.67*w);
    }
  `,`
    varying vec2 coord;varying vec2 light;
    void main(){
      float d=abs(coord.x)+coord.y*coord.y;
      float a=mode==3.?step(d,.91):exp(-3.2*d);
      gl_FragColor=vec4(tint(light.y)*3.1,light.x*a*life);FINAL
    }
  `,11,!0);let B=f===72,i=[34,70,71,72,75,78,97].includes(f),r,C;if(i){S.shadow=v(B?1:0);let j=`
      uniform float shadow;
      float stoneNoise(vec3 p){
        vec3 a=floor(p),b=fract(p);
        b=b*b*(3.-2.*b);
        float n=dot(a,vec3(1.,57.,113.));
        return mix(mix(mix(hash(n),hash(n+1.),b.x),mix(hash(n+57.),hash(n+58.),b.x),b.y),
          mix(mix(hash(n+113.),hash(n+114.),b.x),mix(hash(n+170.),hash(n+171.),b.x),b.y),b.z);
      }
    `;r=u(new dt.SphereGeometry(1,[80,56,40,28][h],[48,36,26,18][h]),`
      varying vec3 local,eye,normalV;
      void main(){
        local=position;normalV=normalMatrix*normal;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        eye=-mv.xyz;gl_Position=projectionMatrix*mv;
      }
    `,j+`
      varying vec3 local,eye,normalV;
      void main(){
        vec3 p=normalize(local),n=normalize(normalV),v=normalize(eye);
        float cloud=stoneNoise(p*3.4)+.48*stoneNoise(p*8.6)+.28*stoneNoise(p*19.4);
        float strata=stoneNoise(p*38.1)+.57*stoneNoise(p*88.3);
        float scar=pow(1.-abs(sin(cloud*13.+p.y*6.)),4.)*strata;
        vec2 rough=vec2(dFdx(strata),dFdy(strata));
        vec3 dent=normalize(n+vec3(rough*(shadow>.5?.76:.17),0.));
        float angle=sat(dot(v,n));
        float edge=pow(1.-angle,3.);
        vec3 L=normalize(vec3(-.92,.36,-.31+.8*(1.-shadow)));
        float light=sat(dot(dent,L));
        float rim=sat(dot(n,normalize(vec3(-.95,.23,-.33))));
        vec3 color;
        if(shadow>.5){
          float ridge=pow(rim,2.4);
          vec3 surface=vec3(.004,.003,.008)+mix(low,gold,.12)*(.03+.19*light)*cloud;
          surface+=low*.21*scar+vec3(.073,.021,.024)*strata*light;
          color=surface+gold*(.18*ridge+edge*(.47+rim))*(.44+cloud*.62);
          color+=shine*pow(1.-angle,8.)*(.25+.64*ridge);
          color+=gold*scar*pow(light,4.)*.52;
        }else{
          float sheen=pow(sat(dot(normalize(v+L),dent)),45.);
          color=mix(low,gold,.17+.36*light+.19*cloud);
          color+=shine*(sheen+.28*edge)+gold*(.06*scar+.38*edge);
        }
        if(mode==3.)color=floor(color*9.)/9.;
        if(mode==1.)color*=.76;
        if(mode==2.)color+=gold*.33*edge;
        gl_FragColor=vec4(color,life);FINAL
      }
    `,5),B&&(C=u(new dt.PlaneGeometry(2,2),`
      varying vec2 uv0;
      void main(){
        uv0=position.xy;
        vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
        mv.xy+=uv0*length(modelViewMatrix[0].xyz);
        gl_Position=projectionMatrix*mv;
      }
    `,j+`
      varying vec2 uv0;
      void main(){
        vec2 u=uv0;
        float r=length(u),a=atan(u.y,u.x+.00001);
        vec3 q=vec3(u/max(.001,r),now*.43);
        float shape=stoneNoise(q*3.4)+.53*stoneNoise(q*7.77)+.31*stoneNoise(q*19.9);
        float sun=stoneNoise(vec3(u*8.7,now*.44))+.41*stoneNoise(vec3(u*22.,now*.91));
        float radius=.529+.006*shape;
        float d=r-radius;
        float halo=exp(-abs(d)*9.)*pow(max(0.,shape),2.);
        float threads=pow(abs(sin(72.*a+shape*17.+now)),9.)*halo;
        float upper=exp(-abs(d)*68.)+exp(-abs(d-.048*shape)*116.)*.59;
        vec3 c=gold*(halo*.54+threads*.32+upper*.92)+shine*exp(-abs(d)*149.)*1.41;
        c+=mix(low,gold,sun)*(.6+sun)*(1.-smoothstep(-.02,.0,d));
        c+=gold*exp(-abs(u.y+.072)*57.)*exp(-abs(d)*5.)*.46;
        float opacity=(1.-smoothstep(.76,1.,r))*life;
        if(mode==3.)c=floor(c*6.)/6.;
        if(mode==1.)c*=.75;
        gl_FragColor=vec4(c,opacity);FINAL
      }
    `,4,!0))}function g(j,P){r.position.set(...j),r.scale.setScalar(P),r.rotation.y=t.loop?l*S.phase.value:S.now.value*.26,r.rotation.z=.21*e(S.now.value)}function Y(j,P){x.setDrawRange(0,j*6),b.setDrawRange(0,P),x.index.clearUpdateRanges(),x.index.addUpdateRange(0,j*6),x.index.needsUpdate=!0;for(let V of[x,b])for(let $ of Object.values(V.attributes)){let q=(V===x?j*2:P)*$.itemSize;$.clearUpdateRanges(),q>0&&($.addUpdateRange(0,q),$.needsUpdate=!0)}oe.visible=j>0,X.visible=P>0}return{uni:S,steps:w,detail:G,globe:g,corona:C,capacity:F,triCap:z,lines:x,stone:b,positions:O,offset:ie,amount:ae,indices:N,verts:W,types:U,upload:Y}}function mr({tri:s,line:t,tube:e,gem:a,flare:o,stroke:l,sub:f,lerp:p,polar:c,hor:d,each:n,detail:h,steps:w,random:G}){let{sin:M,cos:v,PI:T,max:m,min:A,hypot:S}=Math,k=2*T,u=(R,Z)=>[R[1]*Z[2]-R[2]*Z[1],R[2]*Z[0]-R[0]*Z[2],R[0]*Z[1]-R[1]*Z[0]],x=R=>{let Z=S(...R)||1;return R.map(D=>D/Z)},b=(R,Z)=>[Z[0]-R[0],Z[1]-R[1],Z[2]-R[2]],F=(R,Z,D)=>f(R,D*Z[0],D*Z[1],D*Z[2]),z=(R,Z,D,_,B)=>{s(R,Z,D,B),s(R,D,_,B)};function O(R,Z,D=.62,_=h?22:13,B=h?6:4,i=[0,0,1]){if(Z<=2e-4)return;let r,C=R(0),g=C;for(let Y=0;Y<=_;Y++){let j=Y===_?g:R((Y+1)/_),P=x(b(C,j)),V=u(P,i);S(...V)<1e-5&&(V=u(P,[0,1,0])),V=x(V),i=x(u(V,P));let $=[];for(let q=0;q<B;q++){let L=k*q/B;$.push(F(F(g,V,Z*v(L)),i,Z*M(L)))}if(r)for(let q=0;q<B;q++){let L=(q+1)%B;z(r[q],r[L],$[L],$[q],D)}r=$,C=g,g=j}}function ie(R,Z,D,_=0,B=k,i=0,r=.65){if(Z<.002||Math.abs(B)<.002)return;let C=g=>f(R,Z*v(_+B*g),Z*M(_+B*g)*v(i),Z*M(_+B*g)*M(i));O(C,D,r,m(5,Math.ceil(w*Math.abs(B)/k)),h?6:4,[0,-M(i),v(i)]),l(w,.33*D,.68,g=>f(C(g),0,-D*M(i),D*v(i)))}function ae(R,Z,D,_=0,B=.48,i=A(.32,D*.67)){if(A(Z,D,i)<.001)return;let r=(V,$,q)=>f(R,V*v(_)-$*M(_),V*M(_)+$*v(_),q),C=(V,$,q)=>{let L=A(V,$)*.29;return[[-V+L,-$],[V-L,-$],[V,-$+L],[V,$-L],[V-L,$],[-V+L,$],[-V,$-L],[-V,-$+L]].map(([le,ee])=>r(le,ee,q))},g=A(.08,Z*.18,D*.26),Y=C(Z,D,i*.69),j=C(Z,D,-i),P=C(Z-g,D-g,i);for(let V=0;V<8;V++){let $=(V+1)%8;z(j[V],j[$],Y[$],Y[V],B*.72),z(Y[V],Y[$],P[$],P[V],.82),s(P[V],P[$],r(0,0,i+.009),B),s(j[$],j[V],r(0,0,-i),B*.55)}if(Z>.23&&D>.052)for(let V of[-1,1]){let $=V*(D-g)*.74;t(r(-Z*.8,$,i+.012),r(Z*.8,$,i+.012),A(.022,.11*D),.7)}}function N(R,Z,D,_=0,B=0,i=.69,r=!0){if(D<5e-4)return;let C=x(b(R,Z)),g=x(u(C,Math.abs(C[2])>.94?[0,1,0]:[0,0,1])),Y=u(g,C),j=F(g,g,v(B)-1);g=F(j,Y,M(B));let P=u(g,C),V,$=h?10:6;for(let q=0;q<=$;q++){let L=q/$,le=M(T*L),ee=D*le*(.63+.67*L),ne=F(p(R,Z,L),g,_*le),ue=F(ne,P,-ee*.23),fe=[F(ue,g,-ee),F(ne,P,ee*.45),F(ue,g,ee)];V&&(z(V[0],fe[0],fe[1],V[1],i*.74),z(V[1],fe[1],fe[2],V[2],i),z(V[0],V[2],fe[2],fe[0],i*.46),r&&t(V[1],fe[1],A(.024,D*.23),.83)),V=fe}}function W(R,Z,D=0,_=1,B=6){if(Z<.002)return;let i=c(R,Z*1.25*_,D+T/2),r=c(R,-Z*_,D+T/2),C=g=>c(R,.71*Z*v(g),D,.71*Z*M(g));n(B,(g,Y)=>{let j=C(g),P=C(g+k/B);s(j,P,i,1.22+.33*G(Y)),s(P,j,r,1.08+.31*G(Y+1)),Y%2===0&&t(j,i,A(.035,.12*Z),.72)}),o(i,.56*Z,.84)}function U(R,Z,D,_,B=.8,i=w){if(Z<=1e-4||B<=.001)return;let r,C=R(0),g=C,Y=j=>_+D*j+.17*M(8*j+_);for(let j=0;j<=i;j++){let P=j/i,V=j===i?g:R((j+1)/i),$=x(b(C,V)),q=x(u($,[.03,0,1])),L=u(q,$),le=Y(P),ee=Z*Math.sqrt(m(0,4*P*(1-P)))*(.92+.079*M(P*19+_)),ne=F(F([0,0,0],q,ee*v(le)),L,ee*M(le)),ue=[F(g,ne,-1),F(g,L,ee*.38),F(g,ne,1)];r&&(z(r[0],r[1],ue[1],ue[0],1.86),z(r[1],r[2],ue[2],ue[1],2.08),t(ue[2],r[2],A(.047,Z*.28),B),t(ue[0],r[0],A(.028,Z*.15),B*.61)),r=ue,C=g,g=V}l(i,Z*.43,B*.65,R,.94)}function E(R,Z,D,_=9,B=1){n(_,(i,r)=>{let C=Z*(.83+.24*G(r)),g=.59+.59*G(r+33),Y=(V,$)=>{let q=i+D+.53*g*V+1.79*$*B*M(T*V*.81)/_,L=.57*v(i*3+D)*V+V*(1-B)+.39*M(T*V)+.17*$*$*V-.18*V**4;return c(R,C*V*(1-.19*$*$),q,Z*L)},j=h?13:7;for(let V=0;V<j;V++){let $=V/j,q=(V+1)/j;for(let L of[-1,-.5,0,.5]){let le=.41+.28*(1-L*L)+.27*$;z(Y($,L),Y(q,L),Y(q,L+.5),Y($,L+.5),le)}t(Y($,-1),Y(q,-1),.027*Z,.87),t(Y($,1),Y(q,1),.021*Z,.63),t(Y($,0),Y(q,0),.019*Z,.84)}let P=Y(1,0);o(P,.19*Z,.71)}),a(f(R,0,0,.24*Z),.19*Z)}function oe(R,Z,D,_,B,i){if(D<.001)return;let r=Y=>{let j=M(T*Y);return f(p(R,Z,Y),-B*_*j*.26,-_*j,.29*j+.08*j*M(i+Y*7))},C=(Y,j)=>{let P=D*Math.pow(m(0,M(T*Y)),.64)*(.8+.24*Y);return f(r(Y),-B*j*P*.32,j*P,-P*(.41+.34*j))},g=h?20:9;for(let Y=0;Y<g;Y++){let j=Y/g,P=(Y+1)/g;for(let V of[-1,1]){let $=V>0?.47:.79;z(r(j),C(j,V),C(P,V),r(P),$),h&&Y>1&&Y<g-2&&t(r(j-.074),C(P,V),.011,.51)}}l(g,D*.16,.98,r,.77),l(g,D*.21,.92,Y=>C(Y,1),.81)}function X(R,Z,D,_=0){if(D<.02)return;let B=i=>f(R,0,i*D);e(R,B(1),Z,Z*.83,.32,10,_);for(let i of[.06,.19,.84,.97])e(B(i-.026),B(i+.026),Z*1.26,Z*1.26,.78,10,_);n(5,i=>t(d(B(.1),Z,i+_),d(B(.91),Z*.87,i+_),Z*.09,.62)),W(B(1.02),Z*.87,0,1.48)}return{rail:O,hoop:ie,plate:ae,leaf:N,crystal:W,ribbon:U,bloom:E,column:X,quad:z,feather:oe}}function ur({sub:s,lerp:t,polar:e,hor:a,line:o,arc:l,stroke:f,flare:p,gem:c,tube:d,spike:n,rail:h,plate:w,hoop:G,leaf:M,crystal:v,ribbon:T,each:m,sides:A,random:S,detail:k,steps:u}){let{sin:x,cos:b,PI:F,min:z,max:O}=Math,ie=2*F;function ae(D,_,B=0,i=0){if(_<.012)return;let r=(g,Y,j=0)=>s(D,g*b(Y),g*x(Y)*b(i)-j*x(i),g*x(Y)*x(i)+j*b(i));G(D,_,.047*_,B,ie,i,.47),l(D,_*.797,B,ie,.023,.82,i);let C=_<.55?6:12;m(C,(g,Y)=>{let j=g+B,P=r(.85*_,j),V=r(.98*_,j);if(o(P,V,.026,.87),o(P,r(.91*_,j+.083),.014,.82),Y%2===0&&(o(r(_*.765,j),r(_*.765,j+ie/3),.016,.63),c(r(.939*_,j,.071*_),_*.049,.84),_>.62&&l(D,1.08*_,j-.36,.72,.046,.82,i,.91)),k&&_>.65)for(let $=1;$<=4;$++)o(r(.89*_,j+$*.104),r((.956-.04*($%2))*_,j+$*.104),.016,.7)}),p(D,_*.97,.32)}function N(D,_,B,i=16){if(_<.02)return;G(D,_*.795,_*.083,0,ie,0,.47),G(D,_*.578,_*.033,0,ie,0,.71);let r=s(D,0,0,.096*_);l(r,_*.759,0,ie,.026,.77),m(i,(C,g)=>{let Y=C+B,j=e(D,_*.801,Y),P=e(D,_*.986,Y);d(j,P,_*1.72/i,_*1.17/i,.51,5,F*.21),g%2===0&&(h(V=>e(D,_*(.14+.62*V),Y+.37*x(F*V)),.037*_,.58,9,4),o(e(r,.63*_,Y),e(r,.829*_,Y),.029,.83),c(e(r,_*.68,Y),.04*_))}),d(s(D,0,0,-.17),s(D,0,0,.19),.25*_,.19*_,.42,12),v(s(D,0,0,.19),_*.174,B,1.06,8)}function W(D,_,B=.44,i=.125,r=0,C=22){let g=Y=>s(t(D,_,Y),0,-x(Y*F)*B,.18*x(Y*F*2+r)*x(F*Y));f(C,.13,.14,g);for(let Y=0;Y<C;Y++){let j=g(Y/C),P=g((Y+1)/C),V=t(j,P,.5),$=Math.atan2(P[1]-j[1],P[0]-j[0]),q=L=>{let le=i*x(L*ie)*(Y%2?.42:.74),ee=b(ie*L),ne=t(j,P,.5+.51*ee);return s(e(ne,i*.35*ee,$),-x($)*le,b($)*le,i*x(L*ie)*(Y%2?.88:.21))};h(q,i*.204,.59,k?10:7,4),k&&f(8,i*.159,.79,L=>s(q(L),0,0,i*.18)),Y%5===0&&p(V,.19,.49)}}function U(D,_,B=.06,i=0){if(B<.001)return;let r=C=>{let g=x(C*F);return s(t(D,_,C),g*(.22*x(C*37+i*11)+.089*x(C*138-i*17)),g*.14*b(C*67-i*13),g*.17*x(C*57+i*6))};f(47,B*3.14,.32,r,.69),f(47,B,1.18,r,.47);for(let C=0;C<5;C++){let g=.15+.128*C;f(10,.47*B,.63,Y=>s(r(g+Y*.21),Y*(S(C+44)-.5)*1.37,.11*x(Y*7)*Y,.43*Y),.94)}p(_,6*B)}function E(D,_,B,i=0){let r=s(D,.26*_*B*x(i*2),0,.23);A(C=>{let g=Y=>s(D,(Y-.5)*_*2,C*_*.55*B*x(F*Y),.14*x(F*Y));h(g,_*.044,.62,u),f(u,_*.051,.94,Y=>s(g(Y),0,0,.05),.78),m(11,(Y,j,P)=>{j>0&&M(g(P),s(g(P),(P-.5)*.51,C*_*(.15+.19*x(P*F)),.08),.049*_,C*.079,.32,.71)})}),G(r,.405*_*B,.051*_*B,0,ie,0,.84),m(24,(C,g)=>o(e(r,.19*_*B,C),e(r,(.31+.079*S(g))*_*B,C+.19),.039,.92)),v(r,_*.187*B,i*.25,1.56),p(s(r,0,0,.21),.81*_*B,.98)}function oe(D,_,B,i=0){if(!(_<.02)){for(let r of[-.16,0,.13])G(s(D,0,_*r),_,_*(r===0?.12:.049),0,ie,F/2,.67);m(10,(r,C)=>{let g=r+.34*i,Y=a(D,_,g),j=(.56+.64*B)*(C%2?.61:1)*_,P=a(D,_*(1.55-.61*B),g,j);M(Y,P,_*.23,.061*_,-g+F/2,.86),v(P,_*.079,0,1.24),h(V=>a(D,_*(1+.14*x(F*V)),g+ie/10*V,.23*_+.18*_*b(ie*V)),_*.042,.57,9),c(a(D,1.14*_,g,.046*_),_*.089)})}}function X(D,_,B=1){let i=(r,C)=>s(D,B*(r*b(_)-C*x(_)),B*(r*x(_)+C*b(_)));d(i(0,-1.82),D,.078*B,.126*B,.29,9);for(let r=0;r<8;r++)d(i(0,-1.72+r*.16),i(0,-1.67+r*.16),.123*B,.12*B,.76,9);w(D,.73*B,.343*B,_,.26),A(r=>{w(i(.65*r,0),.132*B,.41*B,_,.72),w(i(.41*r,0),.039*B,.371*B,_,.78)}),v(s(D,0,0,.33*B),.183*B,_)}function R(D,_,B){N(D,_,B*.5,24),G(D,.996*_,.031*_);let i=s(D,0,0,.17);m(60,(r,C)=>{let g=C%5===0;o(e(i,_*.95,r),e(i,_*(g?.793:.91),r),g?.046:.018,g?1.12:.59),g&&c(e(i,_*.745,r),.034*_)});for(let[r,C]of[[-2*B,.77],[-B,.52]])M(i,e(i,_*C,r),.062*_,0,.13,.88);p(i,_*.79,.42)}function Z(D,_,B,i,r){let C=(g,Y)=>[D+g*i+.13*g*x(r+Y*7),_+B*Y-.36*g*g,.46*g*b(g*8+r+Y*4)];for(let g=0;g<13;g++){let Y=g/12;f(23,.026,g%3?.64:1,j=>C(Y,j),.22),g!==12&&T(j=>C(Y+.04,j),.1,1.62,r+Y*2,.48,18)}}return{seal:ae,gear:N,chain:W,bolt:U,eye:E,crown:oe,hammer:X,timepiece:R,curtain:Z}}var{sin:qt,cos:ha,abs:X2,PI:_t,min:H2,max:Xl,exp:Ms}=Math,oa=2*_t;function vr(s){let{k:t,random:e,seed:a,sub:o,polar:l,hor:f,lerp:p,each:c,sides:d,o:n,stroke:h,line:w,arc:G,flare:M,gem:v,tube:T,tri:m,u:A,ring:S,sword:k,anchor:u,tablet:x,pin:b,pedestal:F,low:z,up:O,left:ie,pulse:ae,pivot:N,rail:W,plate:U,hoop:E,leaf:oe,crystal:X,ribbon:R,cycle:Z,bloom:D,column:_,seal:B,gear:i,chain:r,bolt:C,eye:g,crown:Y,t:j,h:P,w:V,v:$,z:q,a:L,b:le,c:ee,lag:ne,kick:ue}=s;switch(t){case 0:{let fe=[0,.74+1.94*L-.18*le+.12*ue,0],y=.64+.71*L;B(z,1.98,-V,_t/2),Y(fe,y,le,j),d(I=>{let H=o(fe,I*y,0,0),Q=p(H,[I*2.56,.39,.2],ee);r([I*2.89,.25,-.72],Q,.12+.38*le,.093,j,15),X(Q,.16,I*.29)}),ae(fe);break}case 1:{d(fe=>{let y=[-3.1*fe,.59,-.34],I=[(2.07+le)*fe,3.8+.67*le,.45];r(y,I,1.42*(1-le)+.09+.13*ue,.173,j,29);for(let H of[y,I])E(H,.31,.069,.4,5.25,.39*fe),X(o(H,0,.24),.146)}),B(n,1.57-.54*le+.17*ue,.41*V),X(n,.87-.32*le,.31*$),ae(n);break}case 2:{d(fe=>{let y=[fe*(1.93-.54*le+.49*ee),2.48,.33*fe*$];X(y,.76,fe*.29*q),B(y,1.01,V*fe,.39*fe),R(I=>[fe*(2.37*qt(_t*I)+1.42*ee),2.51+qt(oa*I)*1.51*(1-.32*le),fe*.72*ha(oa*I)+.19*$],.24-.12*ee,4.7*fe,V+fe),M(o(y,0,.84),.55)}),ae(n);break}case 3:{let fe=[.33*$,1.19+2.32*L-.46*le-.88*ee+.14*ue,.26*q];u(fe,1.01),r(z,o(fe,0,-.7),.12,.129,j,13);let y=A(P,.21,N)*(1-A(P,.49,.79));d(I=>C(o(fe,I*(1.74+.31*qt(j)),2.35),o(fe,0,1),.115*y,j+I)),C(fe,z,.146*y,j),S(z,.58+1.71*ee,V),ae(z,2);break}case 4:{c(3,(fe,y)=>{let I=(y-1)*1.92,H=A(P,.31+.15*y,.44+.15*y),Q=[I,2.52+.21*qt(j+y)-1.81*H,0];r([I,5.05,0],o(Q,.31*H,.57),.22,.11,j,14),U(Q,.59,.5,.18*H),E(o(Q,.49*H,.48),.43,.083,-.12+H,_t*1.17,.54*H),X(o(Q,0,0,.37),.19+.13*H),R(ce=>o(Q,.49*qt(ce*7+j+y)*ce,3.54*ce*H,.37*ha(ce*6+j)),.31*H,3.2,j+y)}),ae(n);break}case 5:{let fe=[-2.65+5.14*le-4.23*ee,2.38+.53*$,.36*q];r(ie,fe,.44+.38*q,.111,j,19),d(y=>oe(fe,o(fe,.91,.39*y),.146,.23*y,.26,.81)),c(3,(y,I)=>R(H=>[6.9*H-3.45,1.03+.41*I+(.36+.61*le)*qt(7*H+V+I),I*.42-.66+.34*ha(V+5*H)],.41,2.63,j+I)),ae([2.62,2.15,0],1.61);break}case 6:{r([-2,.55,.13],[2,.55,.13],-.82,.13,j,19),S(z,1.92,V),d(fe=>{let y=I=>f(z,.57+.31*qt(_t*I),fe*(I*6.28+V),3.22*le*I);W(y,.096*le,.42),c(7,(I,H,Q)=>oe(y(Q),f(y(Q),1.01*le,I+V,.47*le),.24*le,.3*le,I))}),D([0,.52+3.19*le,0],.24+1.17*A(P,.36,.78),V,11,le),ae([0,3.69,0]);break}case 7:{let fe=I=>[-2.91+5.82*I,3.29-qt(_t*I)*(1.23+.32*$),.34*qt(5*I+V)];d(I=>{_([I*2.91,.1,0],.24,3.64+.16*$),r([-2.91,3.29,.56*I],[2.91,3.29,.56*I],1.23+.32*$,.143,j,24)}),c(15,(I,H)=>U(fe(H/14),.205,.113,.2*qt(H+V),.48,.49));let y=I=>o(fe(.5+.5*ha(V-I*1.38)),0,.39);b(y(0),.29),R(y,.211,2.72,j),M(y(0),1.69,1.53),d(I=>{h(41,.044,.88,Q=>o(fe(Q),0,.19,.41*I));let H=o(fe(I>0?1:0),0,.67);X(H,.31,.14*$),M(H,1.31,.45+.64*(1+I*q)*.5)});break}case 8:{let fe=H=>[-2.51+5.02*H,2.49-.33*ha(9*oa*H),.32*qt(9*oa*H)];d(H=>R(Q=>[5.46*Q-2.73,2.47+H*(.29-.18*ee)+.09*qt(Q*9+j),.09*H],.18,2.71,V)),h(113,.043,1,H=>fe(H*le));let y=fe(le);oe(o(y,.68,1.96),y,.087,.013,.15,.87);let I=o(y,.68,1.96);E(I,.145,.028),R(H=>o(p(I,ie,H),0,.41*qt(H*9+V)*qt(H*_t),.64*qt(H*_t)),.079,3,j),ae(y);break}case 9:{let fe=y=>f(z,1.91-y*.98,y*14+a,1.44*y);W(fe,.119,.45,72),h(86,.11,1,y=>fe(y*le)),b(fe(le),.26),c(13,y=>{let I=f(z,2.21,y);oe(I,f(z,2.71-2.24*ee,y+.34,1.02+2.26*ee),.25,-.47,y,.89)}),ae(fe(1));break}case 11:{d(y=>{let I=[y*.91,1.41,0];x(I,1.06,y*(.56-.34*le));for(let H=0;H<4;H++)U(o(I,0,.32+H*.041,.12),.943,.046,y*(.62-.36*le+.057*H),.65);R(H=>[y*(1.62*H+.19*qt(6*H+V)),1.78+1.74*H*le,.47*qt(H*5+j)],.103*le,3,V)});let fe=[0,1.67+1.59*le,0];c(9,(y,I)=>{let H=ce=>l(fe,le*(1.11+.47*qt(5*ce)),ce,.4*ha(3*ce+j)),Q=y+.52*j;b(H(Q),.113*le),w(H(Q),H(Q+oa/9),.026*le)}),E(fe,1.88*le,.051,0,oa,.46*$),B(fe,.63*le,-V,.31),ae(fe);break}case 12:{let fe=Ms(-((P-.292)**2)*284)+Ms(-((P-.68)**2)*271),y=I=>{let H=I*oa,Q=.066+.024*fe;return o(n,16*Q*qt(H)**3,Q*(13*ha(H)-5*ha(2*H)-2*ha(3*H)-ha(4*H)),.16*ha(H*3))};c(12,(I,H)=>{let Q=I+.24*$,ce=l(n,1.43+.51*fe,Q,.29*ha(I*3+V));U(ce,.398,.181,Q+_t/2+.92*fe),oe(ce,l(n,2+.53*fe,Q+.32),.127,.16,Q),X(o(ce,0,0,.18),.097,Q)}),W(y,.101,.84,52),h(55,.13,1,y),X(n,.45+.25*fe,.28*$),M(n,2.18,fe),ae(n);break}case 13:{let fe=[1.36*$,2.43+$*$*.41,.36*q],y=[fe[0]+$*1.44,.15,.29*q];r([0,5.46,0],o(fe,0,.81),.14,.095,j,13),X(fe,.77,.31*$,1.08,9);for(let I of[-1,1])E(o(fe,0,I*.53),.53,.084,0,oa,_t/2);c(6,I=>W(H=>f(fe,.52+.19*qt(_t*H),I,-.53+1.06*H),.046,.56,10)),c(9,(I,H)=>{let Q=f(y,1.21,I);w(fe,Q,.21,.11),R(ge=>p(fe,Q,ge),.21,1.6,j+I,.11,19);let ce=Z(P*3+H*.618);v(p(fe,Q,ce),.071*qt(_t*ce))}),M(fe,1.33),M(y,1.59,.48),G(y,1.27,0,oa,.071,.66,_t/2);break}case 14:{let fe=[0,2.54,-1.45+1.45*le+.91*ee];k(fe,_t+.31*$,1.14),E(n,2.02,.126),c(14,(y,I)=>{let H=A(P,N,N+.18+.176*e(I)),Q=l(n,1.51+1.1*H,y+H*.24,(.3+e(I))*H),ce=p(n,Q,H);m(ce,l(Q,.58,y+_t/2+H),l(Q,-.58,y+_t/2+H),1.23+.34*e(I)),w(ce,Q,.021,.64),X(Q,.139+H*.061,y+H*3)}),ae(n);break}case 15:{F(.92,.12);let fe=[0,1.46,0];T(z,fe,.18,.61,.41,14),E(fe,.68,.079,0,oa,_t/2),c(5,(y,I)=>R(H=>f(fe,.49+.26*H*qt(V+H*7),y+j+5*H,2.14*le*H),.19*le,3.51,j+I)),g([0,3.63,0],1.83,A(P,.28,.61),j),ae([0,3.63,0]);break}case 16:{let fe=A(P,.09,.68),y=f(z,1.89,oa*fe,1.16);T(z,y,.08,.159,.59,9),c(6,(I,H)=>R(Q=>f(y,.33*(1-Q),I+Q*6-j*2,1.46*Q),.142,3,j+H)),G(z,1.91,0,oa*fe,.14,1,_t/2),c(21,(I,H,Q)=>{let ce=A(fe,Q,Q+.08);R(ge=>f(z,1.93+.18*qt(6*ge+j*3),I+ge*.27,ge*(.76+.31*qt(4*j+H))*ce),.16*ce,2,j+H)}),ae(f(z,1.9,oa*A(N,.09,.68)));break}case 17:{let fe=[1.94,2.02,2.16,2.35,3.46,3.98,4.27,4.36],y=[1.43,1.44,1.29,1.16,1.02,.83,.47,.12];for(let H=1;H<fe.length;H++)T([0,fe[H-1],0],[0,fe[H],0],y[H-1],y[H],.53,26);for(let H of[1,3,5,6])E([0,fe[H],0],y[H],.063,0,oa,_t/2);c(12,H=>oe(f([0,2.34,0],1.17,H),f([0,3.78,0],.94,H),.146,.19,H));let I=[1.13*qt(V)*Ms(-Xl(0,ne)*5),1.82,0];T(O,I,.062,.088,.36),v(I,.32),c(5,(H,Q)=>{let ce=A(ne,.052*Q,.59+.052*Q);G([0,1.89-1.74*ce,0],1.27+2.26*ce,0,oa,.09,qt(_t*ce),_t/2)}),ae([1.13,1.92,0]);break}case 18:{let fe=[0,3.71-2.83*le+1.35*ee+.16*ue,0];F(1.98,.14),E(o(fe,0,.94),.96,.171),i(fe,.71,V*.4),U(fe,1.16,.33),T(o(fe,0,-.31),o(fe,0,-.54),.9,1.17,.46,14),B([0,.389,0],1.74*A(P,.48,.67),.32*V,_t/2),ae([0,.38,0],1.97);break}case 19:{d(fe=>{X([fe*(.43+.94*le),1.34-.28*le,0],.83,-fe*.63*le);let y=I=>[fe*qt(I*6)*.46,1.22+2.91*I*le,.23*ha(I*7)];W(y,.086*le,.51),c(7,(I,H,Q)=>oe(y(Q),f(y(Q),1.07*le,I,.51*le),.21*le,.29*le,I))}),D([0,1.22+le*2.91,0],.16+1.03*ee,.37*j),ae([0,1.41,0]);break}}}var{sin:rt,cos:xa,abs:Hl,PI:Re,min:Y2,max:Z2,exp:K2}=Math,Xa=2*Re;function gr(s){let{random:t,k:e,sub:a,polar:o,hor:l,lerp:f,each:p,sides:c,o:d,floor:n,line:h,arc:w,flare:G,gem:M,tube:v,globe:T,u:m,sword:A,pin:S,pedestal:k,cycle:u,low:x,up:b,pulse:F,pivot:z,rail:O,plate:ie,hoop:ae,leaf:N,crystal:W,ribbon:U,column:E,seal:oe,gear:X,chain:R,bolt:Z,hammer:D,timepiece:_,t:B,h:i,w:r,v:C,z:g,a:Y,b:j,c:P,d:V}=s;switch(e){case 20:{_(d,2.27,-r);for(let $ of[-1,1])X(a(d,$*1.04,-.46,-.22),.571,$*r*2,12);N(a(d,0,0,.25),o(d,1.56,6*r,.25),.061,.12,.15),w(d,2.44,r,5.74,.073,.95,0,.65),oe(a(d,0,0,.31),.48,-r,.28);break}case 21:{let $=Re*j,q=(L,le=0,ee=0)=>a(d,le*xa($)-L*rt($),L*xa($)+le*rt($),ee);for(let L of[-1,1]){let le=q(1.86*L);ie(le,1.13,.124,$,.51,.51);for(let ne of[-1,1])v(q(-1.85,.89*L,.31*ne),q(1.85,.89*L,.31*ne),.084,.086,.51,8);let ee=q(L*.17);v(le,q(L*1.32),.73,.67,1.34,14),v(q(L*1.32),ee,.67,.085,1.51,14),v(ee,d,.085,.081,.79,9)}p(85,(L,le,ee)=>{let ne=1.69-3.38*u(ee+i*2.7),ue=.23*ne*ne,fe=q(ne,.72*ue*xa(L),.18+.43*Hl(ne)+.07*rt(L));S(fe,.041*rt(Re*u(ee+i*2.7)))}),F(d);break}case 22:{ae(d,2.19,.079);let $=2.1*B;N(d,o(d,2.12,$),.14,.11,.08,.91),p(12,(q,L,le)=>{let ee=m(i,.1+le*.51,.42+le*.43),ne=o(d,1.89-1.42*ee,q+ee*4+C*.28,.51*ee*rt(q+B)),ue=o(d,.34,q+3*ee);ie(ne,.151,.208,q+ee,.57),M(a(ne,0,0,.19),.067),U(fe=>a(f(ne,ue,fe),.29*rt(Re*fe)*xa(q),.29*rt(Re*fe)*rt(q),.36*rt(Re*fe)),.118*ee,2.31,B+q)}),W(d,.43,-B),F(d);break}case 23:{let $=m(i,.06,.33),q=m(i,.61,.81);_(d,1.53,Re*($+q)),p(26,(L,le,ee)=>{let ne=1.31+t(le)*2.59,ue=[(ee-.49)*6.21,5.16-(5.16-ne)*$-(ne-.37)*q,1.37*rt(L*4)];W(ue,.12+.17*t(le+61),L+$*2+q*4,1.49),h(ue,a(ue,0,.39*rt(Re*q)),.067),le%4===0&&w([ue[0],.14,ue[2]],.78*P,0,Xa,.041,1-P,Re/2)}),F(x,2.2);break}case 24:{ie([0,4.91,0],2.65,.132),p(9,($,q,L)=>{let le=[(L-.45)*5.11,4.89,.81*rt(3*L)],ee=2.2+1.79*L,ne=fe=>o(le,ee,-Re*.5+.61*rt((r-fe)*(2+q)),.39*xa((r-fe)*(2+q))),ue=ne(0);v(le,ue,.019,.019,.69,6),h(le,ue,.022),ae(le,.116,.032),W(ue,.29+.067*rt(q*3),.19*rt(r)),G(ue,1.07),U(fe=>ne(.19*fe),.094,1.2,q+r)});break}case 25:{let $=q=>-1.64+2.86*(m(q,.061,.49)-m(q,.49,.87));for(let q=5;q>=0;q--){let L=i-.024*q,le=$(L),ee=ne=>o(d,2.02+.061*q,$(L-.23*ne),.081*q-.44*ne);q||A(d,le-Re/2,1.17),U(ee,.32-.038*q,2.54,B+.17*q,.91-.12*q),G(ee(0),.57,.96-.11*q)}F(o(d,2.02,$(z)));break}case 26:{c($=>{let q=[$*1.74,2.51,0];_(q,1.31,r*$);let L=a(q,-3.48*j*$,$*.36*rt(Re*j),.33);N(L,o(L,1.14,r*2),.093,0,.21),S(L,.17),U(le=>a(f(q,L,le),0,$*.47*rt(Re*le),.26*rt(6*le)),.15*rt(Re*j),2,r)}),Z([-1.74,2.51,0],[1.74,2.51,0],.093*Y*(1-P),B),F(d);break}case 27:{let $=Math.floor(i*12)+m(u(i*12),.45,.82);X([-.88,2.43,0],1.61,$*Xa/24,24),X([1.62,2.43,0],1.06,Re/16-$*Xa/16,16);let q=[-.88+.24*xa(r*12),4.12+.32*(.5+.5*rt(r*12)),0];ie([-.88,5.04,0],1.07,.154),N([-.88,5.07,0],q,.25,.18,0,.61),S(q,.14);let L=.5-.5*rt(r*12);G(q,1.31,.94*L),p(9,(le,ee)=>h(q,o(q,L*(.37+.39*t(ee)),le),.054,L)),R([2.31,4.99,-.17],[2.28,3.21,-.19],.19,.093,B,11);break}case 28:{let $=q=>o([0,4.58,0],2.51,-Re/2+.92*rt(r*2-q*1.3),.54*xa(r*2-q*1.3));R([0,4.58,0],$(0),.12,.084,B,14),p(10,(q,L,le)=>{let ee=$(le);w(ee,.92,0,Xa,.079,1-.94*le,.38*xa(B+le)),L||(ae(ee,.88,.082),W(ee,.54,r),oe(ee,.66,-r))}),U($,.21,4.1,r);break}case 29:{let $=[0,1.37,0];k(1.83,.17),oe($,2.17,r,1.18),N($,[.32,2.85,.44],.33,.16,.28);let q=o($,3.98,.36+1.22*j);U(L=>a(f(q,$,L),.19*rt(Re*L),0,.41*rt(Re*L)),.239,2.57,B),h(q,$,.116,.93),G(q,.96),p(13,(L,le)=>M(l($,2.13,L),.077)),F($);break}case 30:{c(L=>{let le=[L*(1.22+1.72*P),2.43,-.36];ie(le,2.23,1.18,Re/2,.27);for(let ee of[-1.52,0,1.52])ie(a(le,0,ee,.27),1.16,.114);for(let ee of[-.93,.93])ie(a(le,ee,0,.33),2.09,.084,Re/2)}),X(d,1.52*(1-.82*P),r),ae(d,1.78*(1-.82*P),.095);let $=[0,2.41,1.63-.93*Y],q=o($,1.08,Re/2+Re*j);ae(q,.464,.107,0,Xa,.24*r),ie($,1.04,.086,Re/2+Re*j),N(o($,-.99,Re/2+Re*j),o($,-1.13,Re/2+Re*j+.41),.13),h(x,b,.23*P),F(d);break}case 33:{let $=[0,1.08,0],q=[-1.34+1.34*xa(j*1.74),1.73+1.34*rt(j*1.74),0];ie($,1.49,.62,0,.33,.79),ie(q,1.5,.183,j*1.74,.43,.83),c(le=>ie(a($,le*1.09,0,.81),.61,.12,Re/2)),X(a($,0,0,.86),.47,-r,10);let L=[0,1.19+2.37*P+.49*rt(Re*P),0];W(L,.79,r*.27,1.34,9),p(4,(le,ee)=>U(ne=>l(f($,L,ne),.79*rt(Re*ne),le+B+5*ne),.16*P,4,B+ee)),F(a($,0,.64));break}case 34:{let $=3.31+.46*C;p(14,(q,L,le)=>{let ee=(le-.46)*2;N(x,[2.46*ee,1.25+1.27*xa(ee*1.58),-1.34+.63*ee*ee],.42,ee*.31,ee,1.3+.14*rt(q)),N(x,[2.46*ee,.41+.23*xa(ee*2),1.47-.71*ee*ee],.36,ee*.21,-ee,1.31)}),p(5,(q,L)=>U(le=>l(x,.39+.26*rt(le*9+r),q+r+le*5,($-.52)*le),.19,3.79,r+L)),T([0,$,0],.84),ae([0,$,0],1.09,.035,0,Xa,1.18+C*.37),G([0,$,.77],.84);break}case 35:{let $=[0,1.13,0],q=L=>o($,2.21,Re*L);O(q,.153,.49,36),c(L=>E([2.21*L,.1,0],.192,1.07)),p(12,(L,le,ee)=>{let ne=q(ee);W(ne,.166,Re*ee-Re/2),Z(ne,q(ee+1/12),.095*m(j,ee,ee+.08)*(1-P),le+B)}),Z(q(.5),n,.167*m(i,.39,.45)*(1-m(i,.51,.81)),B),F(x,2.22);break}case 36:{c($=>p(5,(q,L,le)=>{let ee=m(i,.16+le*.08,.48+le*.17),ne=[$*(.35+le*3.47+ee*1.54),2.37+.18*rt(L+B),-.41*L];ie(ne,2.32,.37,Re/2,.31);for(let ue of[-1,0,1])W(a(ne,0,ue*1.32,.38),.21,0,1.76)})),p(4,($,q)=>U(L=>l(x,(.92-.55*L)*j,$+B+L*5,L*4.62),.26*j,3,B+q)),h(x,b,.25*j,.93),F(d);break}case 37:{c($=>D([$*(2.94-2.46*j+1.51*P),2.38,0],$*Re/2,1.12)),W(d,.42*(1-P),B),p(21,($,q)=>{let L=P*(.48+.52*t(q)),le=l(d,L*3.36,$,1.52*rt(L*Re)-1.86*P);v(le,a(le,0,.089*P),.19*P,.19*P,.82,10),w(le,.163*P,0,Xa,.036,.87,Re/2)}),F(d,1.97);break}case 38:{let $=L=>[1.49-2.83*L,4.11-1.02*L+.29*rt(L*Re),.51*L];p(15,(L,le,ee)=>ae($(ee),.12+.82*ee,.103,0,Xa,Re*.321,.61)),O($,.173,.51),p(5,(L,le)=>{let ee=ne=>l($(ne),.12+.78*ne,6.1*ne+L,.39*ne*rt(6*ne+L));O(ee,.049,.65),N(ee(.83),a(ee(1),.29*xa(L),-.46,.36*rt(L)),.154,.18,L)});let q=L=>l([-1.26+L*3.1,3.1-L*L*2.83,0],.49,B+L*7);U(q,.237,4.2,B),G(q(1),1.17,j),p(31,(L,le,ee)=>{let ne=u(ee+i*1.33),ue=l([-1.32+ne*3.1,3.1-ne*ne*2.8,0],.63,B+ne*7),fe=rt(Re*ne)*Y;N(ue,l(ue,.46*fe,le+B,.41*fe),.158*fe,.13,le),M(ue,.093*fe)}),F(x);break}case 39:{p(12,(q,L,le)=>{let ee=m(i,.12+.26*le,.43+.28*le),ne=f(l(d,1.29,q),[(le-.49)*5.6,.34+3.63*le,.1],ee);ie(ne,.55,.185,(1-ee)*Re/2,.44,.49),W(a(ne,0,0,.53),.124,q),N(ne,a(ne,.17,.81*(1-ee),.13),.174*(1-ee),.1,q)});let $=q=>[-2.73+5.23*q,.73+3.62*q+.16*rt(q*24*Re),.28];S($(P),.27),U(q=>$(P*q),.18*P,5,B);break}}}var{sin:Ye,cos:ca,abs:Ts,PI:mt,min:Q2,max:ef,exp:tf}=Math,ma=2*mt;function xr(s){let{k:t,sub:e,polar:a,hor:o,lerp:l,each:f,sides:p,o:c,floor:d,line:n,arc:h,flare:w,gem:G,tube:M,tri:v,u:T,ring:m,sword:A,pin:S,pedestal:k,cycle:u,low:x,up:b,pulse:F,pivot:z,rail:O,plate:ie,hoop:ae,leaf:N,crystal:W,ribbon:U,bloom:E,column:oe,seal:X,gear:R,chain:Z,bolt:D,hammer:_,curtain:B,t:i,h:r,w:C,v:g,z:Y,a:j,b:P,c:V,kick:$}=s;switch(t){case 40:{let q=[-.27,1.51,0];k(1.47,.11),ie([0,.81,0],.86,.52,0,.32,.52),ie([0,1.22,0],1.61,.154),N([1.51,1.17,0],[2.38,1.31,0],.23);let L=ee=>[-1.28+ee,4.34-2.42*ee,.15*Ye(ee*mt)],le=P-.74*V-.031*$;_(L(le),.63*(1-P)-.53*V),A([0,1.51+V*1.52,0],mt*.5*(1-V),1.04),U(ee=>e(L(le*(1-ee*.62)),.51,0,0),.25*(1-V),1.81,i),F(q,1.94);break}case 41:{let q=ne=>[-2.84+3.53*ne,4.83-4.21*ne+.96*Ye(ne*mt),.43*Ye(ne*mt)],L=q(P),le=9.42*P+.34*V,ee=(ne,ue)=>e(L,ne*ca(le)-ue*Ye(le),ne*Ye(le)+ue*ca(le));M(ee(0,-1.69),ee(0,.39),.082,.141,.49,9);for(let ne of[-1,1]){let ue=fe=>ee(ne*(.73+.54*Ye(fe*mt)),(fe-.5)*1.74);O(ue,.096,.92),f(9,(fe,y,I)=>N(L,ue(I),.188,.094*ne,.39*ne,.72))}G(e(L,0,0,.23),.21),U(ne=>q(P*(1-.64*ne)),.39*(1-V),4,i),F(q(1),2.51);break}case 42:{let q=T(r,.14,.53),L=T(r,.53,.594),le=T(r,.53,.78),ee=q-L+.18*Ye(51*(r-.53))*T(r,.53,.59)*(1-T(r,.59,.78)),ne=[-1.81,2.52,0],ue=[-2.31-.82*ee,2.52,0];p(H=>{let Q=ce=>e(ne,-(.5+.73*ee)*ce*ce+.31*Ye(mt*ce),H*(2.14-.31*ee)*ce,.17*Ye(mt*ce));O(Q,.084,.79),N(Q(.03),Q(.77),.158,-.23*H,.21,.76),N(Q(.81),e(Q(1),.29,H*.27),.111,-.1*H),n(Q(1),ue,.032,.88),G(Q(1),.086)});let fe=[-2.31-.82*q+5.69*le,2.52,0],y=e(fe,1.24);M(fe,y,.043,.036,.68,8),N(e(y,-.32),y,.109,0,0,.87),f(7,(H,Q)=>U(ce=>[fe[0]-ce*(.36+3.46*le),2.52+.46*ce*Ye(H+6*ce-i),.46*ce*ca(H+6*ce-i)],.061*q*(1-V),3,i+Q));let I=H=>e([3.8,2.52,0],.37*ca(H*ma),(.87+.39*V)*Ye(H*ma),.91*ca(H*ma));O(I,.077,.68,39),f(9,(H,Q,ce)=>W(I(ce),.113,1.26)),F(y,1.66);break}case 43:{m(x,1.91,C);let q=[-.28+1.84*P,3.7-1.68*P,0],L=[1.56,2.02,0],le=e(q,-3.21,2.43);M(le,q,.074,.114,.52,8),N(e(q,-.64,.52),q,.251,.06,.24,.87),f(14,ee=>{let ne=o(L,1.49-1.31*P,ee+.28,.57*V),ue=o(x,1.77,ee);O(fe=>e(l(ue,ne,fe),.47*ca(ee)*Ye(mt*fe),0,.41*Ye(ee)*Ye(mt*fe)),.073,.47),N(l(ue,ne,.71),ne,.143,.29,ee)}),F(L);break}case 44:{R(c,1.84,C),X(e(c,0,0,.23),1.46,-C);let q=e(c,0,0,.38),L=[-3.52,5.11,.82];n(L,l(L,q,P),.154,1),U(le=>a(q,.14+V*le*3.06,-.61+1.64*le,.88*le),.31*V,2.11,i),h(q,1.71+V,.22,2.65*V,.28,.96,.46,.91),F(q);break}case 45:{let q=T(r,.18,.51),L=T(r,.49,.67),le=[0,3.28-.72*L+.18*$,0];A(le,mt+(1-q)*mt/2,1.22),p(ne=>{let ue=[ne*.82*V,.389,0];ae(ue,1.94,.057,mt/2+(ne<0?0:mt),mt,mt/2,.79),f(9,(fe,y,I)=>W(o(ue,1.91,(I-.5)*mt+(ne<0?mt:0)),.091)),U(fe=>e(ue,ne*fe*2.9*V,.26*Ye(mt*fe),.16*Ye(fe*9)),.164*V,1.67,i)});let ee=ne=>[2.17*Ye(mt*(1-ne)/2),3.28-2.17*ca(mt*(1-ne)/2)-.72*L,0];U(ne=>ee(q*(1-ne*.6)),.27*(1-L),2,C),F([0,.389,0],2.41);break}case 46:{p(ee=>B(ee*(.14+.91*V),.62,3.93,2.61*ee,C));let q=ee=>[-2.61+5.22*ee,2.94-1.01*ee,.56*Ye(ee*mt)],L=q(.5*(P+V));M(e(L,-.82,-1.72),e(L,.23,.78),.083,.095,.46,9);let le=ee=>e(L,1.59*ee,.78-1.27*ee*ee);O(le,.092,.73),N(le(0),le(1),.173,-.34,.4),U(ee=>q(.5*(P+V)*(1-ee)),.38,3,i),F(q(.5));break}case 47:{let q=[0,.18+2.67*P,0];M(x,q,.13,.087,.58,9),ae(q,.59,.099);for(let L of[-1,0,1]){let le=e(q,L*.72,.31);N(q,le,.138,.26*L),N(le,e(le,L*.18,1.48-.34*Ts(L)),.162,-L*.34,.16);let ee=T(r,.18+.12*(L+1),.49+.12*(L+1));f(3,(ne,ue)=>U(fe=>[(fe-.5)*6.11,.46+(.74+L*.33)*Ye(7*fe+C+L)+ee*(1.56+.71*L)+.11*ue,.57*L+.41*ca(fe*6+i+ue*.4)],.33*ee,3.82,i+ue*.37))}F(x,2.1);break}case 48:{let q=le=>[5.71*le-2.93,1.61+1.57*le*Ye(6.7*le-12*r)+1.08*P,.56*Ye(7*le-C)];O(q,.067,.71,59),f(31,(le,ee,ne)=>ae(q(ne),.119,.032,le,ma,le+.31*i));let L=q(1);f(6,(le,ee)=>D(L,e(L,.89*ca(le),1.71*Ye(le),.51*Ye(3*le)),.071*P*(1-V),i+ee)),F([2.78,1.61+1.57*Ye(6.7-12*z)+1.08,0]);break}case 49:{p(q=>{let L=[q*(2.23*(1-P)+.34*V),2.18+.61*Ye(mt*P),.19*q],le=q*(.17+1.16*P-.81*V),ee=e(L,-.79*Ye(le),.79*ca(le));A(ee,le,.81),U(ne=>a(L,1.96,le+mt/2+q*ne*1.72,.61*ne),.191,3.3*q,i)}),F([0,2.18,0],2.03);break}case 50:{let q=le=>o(x,.51+2.59*le,le*(ma*1.68+2.71*P),.24);f(29,(le,ee,ne)=>{let ue=q(ne),fe=.31+.76*(1-ne)+.21*Ye(le*4+C);ie(e(ue,0,.46*fe),fe,.196,mt/2+.24*Ye(le*3+C)),W(e(ue,0,1.43*fe),.086)});let L=le=>e(q(le),0,1.79-1.11*le);U(le=>L(le*P),.176,4,C),w(L(P),1.14,1.33),f(6,(le,ee)=>{let ne=o(d,2.93,le+.37*P);oe(ne,.21,.43+1.07*P)}),oe(d,.41,1.83*P),F(x);break}case 51:{W(c,.87,.31*g),f(3,q=>{let L=ne=>a(c,2.51-.93*P,ne+C*.21,.44*Ye(3*q+i)),le=L(q),ee=L(q+ma/3);Z(le,c,.76*(1-P),.127,i,11),U(ne=>e(l(le,ee,ne),0,.49*Ye(mt*ne)*(1-P),.37*Ye(mt*ne)),.197,2,i+q),W(le,.366,q+i),ae(le,.57,.046,0,ma,.46*ca(q+C))}),F(c);break}case 52:{p(q=>{f(6,(L,le,ee)=>{let ne=ue=>[q*(2.19+.23*Ye(ue*mt*2+i+ee)-ue*ue*2.19*P),.12+ue*(2.17+2.12*P),ee-.42+.29*Ye(7*ue+i)];U(ne,.288+.073*Ye(L),4.12,i+L),S(ne(.69+.26*Ye(i+L)),.076)}),m([2.15*q,.12,0],.84,C)}),W([0,4.29,0],.37*P,.21*g),F([0,4.29,0]);break}case 53:{let q=ue=>o(c,2.61,ue+C*.54),L=Math.floor(5*r),le=u(r*5);f(5,(ue,fe)=>{let y=q(ue),I=.41*Ye(i+ue),H=Q=>e(y,.81*ca(Q),.81*Ye(Q)*ca(I),.81*Ye(Q)*Ye(I));ae(y,.87,.094,0,ma,I),f(12,(Q,ce)=>{v(e(y,0,0,-.116),H(Q),H(Q+ma/12),1.18+.07*Ye(ce)),ce%2===0&&G(H(Q),.073)}),oe([y[0],.14,y[2]],.098,1.51)});let ee=ue=>e(q(ue*ma/5),0,0,.16),ne=l(ee(L),ee(L+1),le);n(ee(L),ee(L+1),.084,Ye(mt*le)),S(ne,.34),w(ne,1.98,1.31);break}case 54:{f(12,(q,L)=>{let le=o(x,1.93-P*1.14,q+i*.38);oe(le,.104,3.81,q),L%3===0&&D(e(le,0,1.52),c,.074,i+L)});for(let q of[.37,4.19])ae([0,q,0],1.94-P*1.14,.085,0,ma,mt/2);D(b,x,.11,i),W(c,.77-.39*P,i),F(c);break}case 55:{f(5,q=>{let L=o(d,1.83,q),le=3.78+.27*g;oe(L,.201,le);let ee=ne=>o(L,.27+.21*(1-ne),q+ne*14+i,le*ne);O(ee,.073,.61,36),f(9,(ne,ue,fe)=>N(ee(fe),o(ee(fe),.44,ne+C,.28),.117,.12,ne)),N(e(L,0,le),e(b,0,.27*g),.171,.37,q)}),E(e(b,0,.27*g),1.27,i,8);break}case 56:{let q=le=>[(le-.5)*6.13,2.13+Ye(le*6)*.56,.81*ca(le*7)];f(15,(le,ee)=>{let ne=ee/14,ue=T(r,.73*ne-.12,.73*ne+.17),fe=q(ne);ie(e(fe,0,-.72-(1-ue)*1.3),.244,.173*ue,.26*(1-ue),.54,.48),ee%3===0&&oe([fe[0],.17,fe[2]],.14,(fe[1]-.94)*ue)});let L=T(r,.05,.91);S(q(L),.34),w(q(L),1.61,.91),U(le=>q(L*(1-.41*le)),.26,4,i);break}case 57:{p(q=>oe([2.61*q,.16,0],.281,4.41)),f(11,(q,L)=>{let ee=[(L-5)*.417,.13+2.53*(1-P)+.22*Ts($),0];M(ee,e(ee,0,3.41),.067,.091,.47,8),N(e(ee,0,.61),ee,.185,.021,.22),W(e(ee,0,3.53),.14)});for(let q=0;q<4;q++)ie([0,.86+.79*q+2.53*(1-P)+.22*Ts($),0],2.42,.09);F([0,.13,0],2.17);break}case 58:{f(14,(q,L,le)=>{let ee=l([(le-.5)*5.92,.17+2.64*le,0],o(x,1.84,q+C,4.33*le),P);ie(ee,.45,.153,i*le*P,.47,.29),W(e(ee,0,.21),.132,q)}),f(3,q=>U(L=>o(x,1.87,q+ma*L+C,4.34*L*P),.242*P,3,i+q));break}case 59:{oe(d,.46,4.73),f(3,q=>{let L=le=>o(x,1.57+.27*g,q+le*10+C,4.16*le);U(L,.166,5,C+q),f(10,(le,ee,ne)=>{let ue=u(ne+r);G(L(ue),.183*Ye(mt*ue))})});for(let q of[.47,4.59])ae([0,q,0],1.54+.27*g,.089,0,ma,mt/2);break}}}var{sin:et,cos:Ma,abs:Rl,PI:zt,min:of,max:sf,exp:yr}=Math,Ko=2*zt;function br(s){let{uni:t,detail:e,steps:a,random:o,k:l,sub:f,polar:p,hor:c,lerp:d,each:n,sides:h,o:w,floor:G,stroke:M,line:v,arc:T,flare:m,gem:A,tube:S,globe:k,u,ring:x,anchor:b,tablet:F,star:z,low:O,up:ie,pulse:ae,rail:N,plate:W,hoop:U,leaf:E,crystal:oe,ribbon:X,column:R,quad:Z,seal:D,gear:_,bolt:B,eye:i,t:r,h:C,w:g,v:Y,z:j,wx:P,wz:V,a:$,b:q,c:L,d:le}=s;switch(l){case 61:{n(7,(ue,fe)=>{let y=p(w,1.51*L,ue+.42,.37*L*Ma(ue*3));U(y,1.81,.139,ue,.817,.41*L,.66),T(y,1.57,ue,.811,.054,1,.41*L),oe(p(y,1.69,ue+.39),.144,ue)}),z(w,1.37*(1-.83*L),g*.26);let ee=ue=>[-2.15+4.31*ue,4.63-4.25*ue,.37],ne=.5*q+.5*L;X(ue=>ee(ue*ne),.19,1.56,r),v(ee(0),ee(ne),.098,1),ae(w);break}case 62:{let ee=fe=>[-2.41+4.82*fe,2.52+.34*et(fe*18)+.14*et(fe*52),.49],ne=ee(q);W(w,2.63*$,.719,0,.37),h(fe=>{let y=f(w,fe*2.52*$,0,.27);S(f(y,0,-.96),f(y,0,.96),.165,.166,.74,12),A(f(y,0,.96),.139)}),M(117,.061,1,fe=>ee(fe*q));let ue=f(ne,.99,1.84,.17);S(ne,ue,.056,.011,.74,7),h(fe=>n(14,(y,I,H)=>{let Q=d(ne,ue,.19+H*.79),ce=et(zt*H)*.48;E(Q,f(Q,.26+fe*ce,.51-fe*ce*.47,.11*et(I)),.092,.082*fe,.46*fe)})),ae(ee(1));break}case 63:{h(ee=>{let ne=ue=>p(w,1.81,-zt*.5+ee*ue*2.89*q,.37*et(zt*ue));N(ne,.086*q,.61,39),n(13,(ue,fe,y)=>{let I=ne(y),H=ne(y+.12);for(let Q of[-1,1])E(I,f(H,.39*ee*Q*q,.14*q,.14*Q*q),.157*q,.17*Q*q,.64*Q);fe%2===0&&A(f(I,0,0,.12),.067*q)})}),z(w,1.08+.27*et(4*r),g),oe(w,.43,r*.41),ae(w);break}case 64:{U(w,1.82,.122),T(w,1.49,g,Ko,.049,.89),n(7,(ee,ne,ue)=>{let fe=u(C,.08+.56*ue,.34+.56*ue),y=p(w,2.98-1.16*fe,ee+.46*et(zt*fe),.71*et(zt*fe));D(y,.461,r+ne),oe(y,.19,.64*r),m(y,.71,yr(-((C-.34-.56*ue)**2)*461))}),z(w,1.39*q,-g),ae(w);break}case 65:{h(ee=>{let ne=[ee*(1.12+q*.61),2.71-.82*L,.17*ee];F(ne,1.12,ee*q*.65);let ue=fe=>f(p(ne,(fe-.5)*1.61,.64*ee*q),0,0,.53);n(8,(fe,y,I)=>{let H=ue(I),Q=c(O,1.4,fe),ce=u(C,.35+I*.17,.74+I*.17),ge=f(d(H,Q,ce),.34*et(ce*7),.76*et(ce*zt),0);oe(ge,.097,fe+r),v(ge,f(ge,.066,.24),.036)})}),B([0,4.34,0],O,.11*q*(1-L),r),ae(w);break}case 66:{n(21,(ee,ne,ue)=>{let fe=zt*.5+(ue-.48)*2.71*(1-q),y=I=>p(O,4.86*I,fe+.19*et(I*zt)*(1-q),.79*et(zt*I)*Ma(ee));X(y,.157*(1-.91*q),1.6,r+ee),ne%3===0&&oe(y(1),.177*(1-.81*q),fe-zt/2)}),v(O,ie,.24*q,.79),D(O,1.66,r,zt/2),ae(O,2.17);break}case 67:{n(22,(ee,ne,ue)=>{let fe=p([ne%2?1.54:-1.54,2.43,0],1.26,ee+r,.54*Ma(ee+r)),y=d(fe,p(w,1.91,ee+.13*r),q),I=f(y,0,.25,.19);W(y,.151,.083,ee),v(y,I,.038),v(I,f(I,ne%2?.13:-.13,.061),.041),A(I,.049)}),D(w,.21+1.49*q,r),h(ee=>X(ne=>p([1.54*ee*(1-q),2.43,0],1.31+.46*q,r*ee+5.23*ne,.56*Ma(r+ne*6.28)),.128,4,g*ee)),ae(w);break}case 68:{oe([0,2.47,0],2.03,0,1.01,8),n(8,(ue,fe)=>{let y=ue+g,I=c(w,1.64,y);E(fe%2?ie:O,I,.111,.16,y),A(I,.091)});let ne=.21+.63*(1-yr(-((j+1)**2)*14));i([0,2.52,1.68],1.29,ne,r),U([0,2.52,1.12],1.72,.056,0,Ko,.27*Y);break}case 69:{n(9,(ne,ue,fe)=>{let y=u(C,.03+.45*fe,.27+.45*fe),I=[(fe-.45)*5.92,4.22-3.71*y,.48*Ma(ne)];oe(I,.441,.31*et(ne)),x([I[0],.139,I[2]],.67*y,r),v(I,f(I,0,.76*et(zt*y)),.066)}),W([0,.31,0],2.96,.14,-.11+.22*q);let ee=[0,.68+L*1.65,.91];_(ee,.28+1.07*L,g),D(f(ee,0,0,.19),.97*L,g),ae(O);break}case 70:{n(5,(ee,ne)=>{let ue=ee+.74*Y,fe=1.44+ne*.221;U(w,fe,.047,0,Ko,ue,.59);let y=H=>f(w,fe*Ma(H),fe*et(H)*Ma(ue),fe*et(H)*et(ue)),I=y(g+ee);oe(I,.19+.04*Ma(ne),g+ee),m(I,.73),X(H=>y(g+ee-1.52*H),.113,3,g+ee)}),z(w,1.14+.073*Y,r),S(p(w,-2.61,1.61+.62*Y),p(w,2.61,1.61+.62*Y),.049,.057,.69,9),k(w,.6);break}case 71:{let ee=[0,.24+2.33*q,0];k(ee,1.06),U(ee,1.42,.09),n(29,(ne,ue,fe)=>{let y=zt*fe,I=p(ee,1.41,y);E(I,p(ee,1.62+(ue%2?.78:1.26)*q,y),.085,.15*et(3*ne+g),.33,.81),ue%3===0&&A(I,.089)}),n(4,(ne,ue)=>X(fe=>[(fe-.5)*7,.37+.12*et(9*fe+r+ue),1.28+.32*ue],.111,3,g+ue)),ae(ee);break}case 72:{let ee=u(C,.06,.47),ne=u(C,.65,.95),ue=[.25-2.85*(1-ee)+2.53*ne,2.57+.064*Y,.19];k(ue,1.65),s.corona.position.set(-.19,2.51,-.14),s.corona.scale.setScalar(3.21);let fe=[-.19,2.51,-.14];n(e?16:9,(y,I)=>{let H=.27*Ma(r*.78+I),Q=.5+.4*Ma(y+zt);M(a,.067+.017*Ma(I),Q,ce=>{let ge=et(zt*ce),we=1.69+ge*(.086+.34*et(I*19+r*.67)**2);return f(p(fe,we,y+r*.23+ce*(.74+H),.14*ge),P*.014*ge,.034*et(13*ce+I),V*.023*ge)},.96)}),T(fe,1.81,zt*.61+r*.18,1.93,.11,.73,.11,.97),T(fe,1.87,zt*1.54-r*.26,.86,.055,.9,-.08,.96),m(f(fe,-1.69,.13),.79,.89),t.spark.value.set(-1.77,2.55,-.03),n(7,(y,I)=>{X(Q=>p(fe,1.73+.43*et(zt*Q),y+.37*r+Q*.72,.46*et(r+Q*7)),.13,4,r+I)});break}case 73:{n(15,(ee,ne,ue)=>{let fe=[(ue-.47)*5.76,3.11+2.07*Rl(ue-.47),.17];z(fe,.31,.71+r*.36);let y=d(fe,[0,3.11,0],q);v(fe,y,.04),m(y,.67)}),B([0,3.11,0],G,.178*u(C,.39,.49)*(1-L),r),ae(O,2.14);break}case 74:{h(ee=>{let ne=p(w,ee*2.19*(1-q),g,.21*ee);oe(ne,.73*(1-L),ee*g),X(ue=>p(w,ee*2.19*(1-q*ue),g-1.97*(1-ue),.31*ee),.241*(1-L),3.7,r)}),n(26,(ee,ne)=>{let ue=u(C,.54,.976),fe=c(w,ue*(1.93+1.24*o(ne)),ee,(1.27*et(ee*3)-.23)*et(zt*ue)-2.34*ue**2);oe(fe,.301*et(ue*zt),ee+ue*6),v(fe,f(fe,0,.39*et(zt*ue),0),.043,et(zt*ue))}),ae(w,2.02);break}case 75:{b(w,1.43),k(p(w,2.02,g),.57),n(4,(ee,ne)=>{X(ue=>p(w,2.11-ne*.15+.14*et(ue*9+r),g-ue*4.21,.41*et(ue*7+ne)),.219,5,r+ne),X(ue=>[(ue-.5)*6.47,.35+.27*et(7*ue+r+ne),.61*ne],.163,3,r+ne)});break}case 76:{h(ne=>R([2.44*ne,.17,0],.144,4.54));let ee=(ne,ue)=>[(ne-.5)*4.88,.59+ue*3.48+.38*et(ne*zt)*Y,2.21*et(ne*zt)*et(ue*zt)*et(g+.17*P)+.12*et(ne*21+r*3)*et(ue*zt)];n(19,(ne,ue,fe)=>{M(a,.029,.71,y=>ee(y,fe)),M(23,.029,.81,y=>ee(fe,y));for(let y=0;y<20;y++)Z(ee(fe,y/20),ee(fe+1/19,y/20),ee(fe+1/19,(y+1)/20),ee(fe,(y+1)/20),1.93)}),h(ne=>N(ue=>ee(ue,ne>0?1:0),.067,.6));break}case 78:{let ee=ue=>[-2.23+2.7*ue,5.1-4.47*ue,.37*et(zt*ue)],ne=ee(q);k(ne,.79-.43*q),n(16,(ue,fe)=>{let y=u(C,.18+.14*o(fe),.66),I=c(ne,.91+1.87*y,ue+r,.57*et(ue*4)+2.26*y-2.37*L);oe(I,.41*(1-y*.86),ue+r),X(H=>d(I,ee(q*(1-.74*H)),H),.181*(1-L),5,r+fe)}),m(ne,1.23),ae([.47,.26,0],2.65);break}case 79:{let ee=[-1.32+2.61*q,4.22-3.01*q,0];v([-1.9,5.03,0],[2.12,.18,0],.147),_(ee,1.38,r*1.85),U(ee,1.83,.057),n(12,(ne,ue)=>{let fe=p(ee,1.62,ne+g);oe(fe,.137,ne);let y=p(ee,1.62,ne+g+Ko/12);v(fe,y,.023),A(d(fe,y,.5),.059)}),ae(ee);break}}}var{sin:tt,cos:sa,abs:Yl,PI:Mt,min:nf,max:lf,exp:cf}=Math,so=2*Mt;function wr(s){let{steps:t,random:e,k:a,sub:o,polar:l,hor:f,lerp:p,each:c,sides:d,o:n,floor:h,stroke:w,line:G,arc:M,flare:v,gem:T,tube:m,spike:A,tri:S,globe:k,u,ring:x,sword:b,anchor:F,pin:z,pedestal:O,cycle:ie,low:ae,up:N,pulse:W,pivot:U,rail:E,plate:oe,hoop:X,leaf:R,crystal:Z,ribbon:D,bloom:_,column:B,seal:i,gear:r,bolt:C,eye:g,crown:Y,hammer:j,curtain:P,t:V,h:$,w:q,v:L,z:le,a:ee,b:ne,c:ue,kick:fe}=s;switch(a){case 80:{c(14,(y,I)=>{let H=f(h,2.14,y),Q=f([0,2.21*ne+.16*fe,0],2.42-2.27*ne,y+.18);R(H,Q,.344,.79*sa(y),-y+.39,1.22+.26*e(I));let ce=p(H,Q,.47);A(ce,f(ce,.39,y,.69),.153)}),Z([0,2.27,0],.89-.51*ue,V*.21),c(5,(y,I)=>D(H=>f([0,2.18,0],.67+H*1.16,y+H*3+V,H*1.83*ue),.17*ue,2,V+I)),W([0,2.21,0]);break}case 81:{c(18,(y,I,H)=>{let Q=(H-.47)*5.83,ce=u($,H*.48,.31+.34*H),ge=(2.68+1.03*e(I))*ce,we=[Q,.13+ge,.36*tt(I)],Me=[Q,.08,we[2]];m(Me,we,.314*ce,.19*ce,1.19+.44*e(I),6,I),Z(we,.31*ce,.26*sa(I),1.81),R(Me,o(we,.49*tt(y),-.46*ce,.41),.219*ce,.17,y,1.43)}),D(y=>[-2.8+5.66*y,.25+2.61*ne+.28*tt(y*7+V),.29],.196*ne,4,V),W([.11,2.81,0]);break}case 82:{let y=u($,.13,.56),I=y+.23*fe,H=(ce,ge)=>f([0,3.54-2.38*I*(1-ge*ge),0],2.86*ge,ce);c(14,ce=>{E(we=>H(ce,we),.025,.61,17,4);let ge=H(ce,1);Z(ge,.186,-.38*sa(ce)),G(ge,o(ge,0,.81,.21),.034)}),c(9,(ce,ge,we)=>w(65,.043,.92,Me=>H(Me*so,(we+.07)*(.97-.053*tt(14*Mt*Me)**2))));let Q=[0,5.09-3.68*y-.53*fe,0];Z(Q,.427,.24*L,.93+.56*tt(Mt*y)),v(Q,.93),W([0,1.36,0]);break}case 83:{O(2.16,.13),oe([0,1.55,0],.17,1.21,.04,.62,.57),d(y=>{let I=y*(2.49-1.91*ne+.12*fe);oe([I,1.43,0],1.27,.291,Mt/2),r([I+y*.46,1.59,-.34],.71,V*y,12),m([I,1.46,0],[3.1*y,1.46,0],.16,.19,.59,9),c(7,(H,Q,ce)=>R([I,.46+2.13*ce,0],[I-.43*y,.53+2.13*ce,0],.131,.031,.18))}),W([0,1.39,0]);break}case 84:{let y=[2.21*le,2.11+L,.38];c(5,(I,H)=>{let Q=l(n,2.13,I+V,.53*sa(2*I+V));X(Q,.624,.086,0,so,.46*tt(V+I)),c(10,(ge,we)=>{let Me=Te=>o(Q,.57*sa(Te),.57*tt(Te)*sa(.46*tt(V+I)),.57*tt(Te)*tt(.46*tt(V+I)));S(o(Q,0,0,.21),Me(ge),Me(ge+so/10),1.23+.21*tt(we))}),G(Q,y,.071*ne,.91);let ce=p(Q,y,ie(H*.13+$*3));v(ce,.72*ne,tt(ie(H*.13+$*3)*Mt))}),Z(y,.41,.38*L),v(y,1.57*ne),W(y);break}case 85:{let y=H=>[-3.14+6.28*H,.14,.27*tt(53*H)+.17*sa(29*H)],I=u($,.05,.79);w(117,.162,.98,H=>y(H*I)),c(24,(H,Q,ce)=>{let ge=y(ce),we=u(I,ce-.08,ce+.03)*(1-u(I,ce+.13,ce+.55)),Me=f(ge,.49,H,.32);G(ge,Me,.073*we),D(Te=>f(ge,.34*Te*tt(Te*7+V),H+Te*7+2*V,Te*we*(2.11+1.92*e(Q))),.221*we,4,V+Q),Z(o(Me,0,.54*we),.28*we,H)}),W(y(u(U,.05,.79)),2.41);break}case 86:{c(16,(y,I)=>{let H=f(ae,1.58,y),Q=f([0,3.64*ne,0],.29+ue*1.91,y+.31*V);R(H,Q,.244,.44*sa(y),y),A(p(H,Q,.57),f(p(H,Q,.69),.32,y),.146)}),_([0,3.11*ne,0],.14+1.72*ue,V,12,.31+.69*ue),W([0,3.16,0]);break}case 87:{let y=1.89-1.19*ne+.09*fe,I=H=>o(n,H&1?y:-y,H&2?y:-y,H&4?y:-y);for(let H=0;H<8;H++){Z(I(H),.247,V*.27+H);for(let Q of[1,2,4])if(!(H&Q)){let ce=I(H),ge=I(H^Q);m(ce,ge,.076,.076,.48,7),D(we=>o(p(ce,ge,we),.23*tt(Mt*we)*tt(V+H),.29*tt(Mt*we)*sa(V+Q),.24*tt(we*7)),.128,3,V+Q)}}Z(n,.67,-V),c(3,(H,Q)=>D(ce=>f(n,.51+.16*tt(9*ce+V),H+ce*6+V,(ce-.5)*1.24),.108*ne,4,V+Q)),i(n,.61,-q,.21),W(n);break}case 88:{d(y=>{let I=H=>[3*y*(1-H)**3,.28+4.41*H*H,.52*tt(H*7+q)];c(5,(H,Q,ce)=>{let ge=ie($*1.75+ce),we=I(ge);M(we,.54+ge*.58,0,so,.11,tt(Mt*ge),Mt*.5*ge),z(o(we,.57*sa(7*ge+V),0,.57*tt(7*ge+V)),.136*tt(Mt*ge))}),c(4,(H,Q)=>D(ce=>f(I(ce),.47+.21*ce,H+ce*13+V),.19,3,V+Q))}),W(ae);break}case 89:{let y=[0,4.91-3.89*ne,.37+.37*ne];F(y,1.07),c(5,(I,H)=>{let Q=ce=>f(h,.37+2.11*ce,I+ce*7+V*1.41,.2+3.89*ce*ce*(1-.63*ue));D(Q,.29,5,V+H),w(t,.048,.87,Q),c(7,(ce,ge,we)=>T(Q(we),.069))}),x(ae,2.52,q),W([0,1.02,0],2.11);break}case 90:{O(1.71,.15),oe([0,1.23,0],1.24,.31,0,.41,.79),c(9,(y,I,H)=>{let Q=(I-4)*.31,ce=ne*(3.25-1.13*Yl(Q));B([Q,1.32,-.71],.167,ce)}),d(y=>{oe([y*1.13,.91,0],.76,.18,Mt/2),R([y*1.18,1.34,.66],[y*1.68,2.69,.67],.27,.41*y)}),Y([0,3.64+.26*tt(V),.27],1.01*ee,ne,V),W([0,3.87,0]);break}case 91:{d(y=>{B([2.31*y,.08,0],.133,4.48),P(y*2.31,2.37,1.94,-1.47*y,V);let I=u($,.31+.09*y,.54+.069*y)*(1-u($,.71,.88));C([2.31*y,4.53,0],[y*ue,.29,0],.138*I,V+y),C([2.31*y,4.53,0],[.97*y,5.67,0],.079*I,V)}),W(ae,2.32);break}case 92:{b(n,0,1.31),c(5,(y,I)=>{let H=Q=>f(n,(.2+3.16*Q)*(1-.96*ne),y+7*Q+V*1.59,(Q-.5)*1.86);D(H,.27*(1-.76*ne),4,V+I),c(18,(Q,ce,ge)=>{let we=H(ge),Me=(.041+.089*e(I*18+ce))*(1-.76*ne);Z(o(we,0,.21*tt(V+ce)*(1-ne)),Me,y)})}),G(o(n,0,-1.2,.11),o(n,0,2.31,.11),.116*ue),W(n);break}case 93:{g([0,2,0],1.87,ne,V),c(11,y=>{let I=f([0,4.41,0],1.68,y+V*.48);R(I,o(I,0,-1.23,.18),.271,.27*sa(y),y,1.38),Z(I,.24,y)}),X([0,4.52,0],1.67,.11,0,so,Mt/2),W([0,2.13,0]);break}case 94:{c(3,(y,I)=>_(n,(2.21-I*.52)*(.21+.79*u($,.06+I*.093,.48+I*.13)),q*(I%2?-1:1)+I*.55,9+I,.19+.81*ne)),c(21,(y,I,H)=>{let Q=ie($+H),ce=l(n,3.29*(1-Q),y+V*1.51,.94*sa(y+q));R(ce,o(ce,.33*sa(V+I),.51,.26),.146*tt(Mt*Q),.19,y+V)}),i(o(n,0,0,1.07),.64*ne,-V),W(n);break}case 95:{c(8,(y,I,H)=>{let Q=[.27*tt(I+V),.24+H*5.1*u($,.21*H,.46+.32*H),.23*sa(V-I)],ce=V*(I%2?-1:1),ge=1.22-H*.53;m(Q,o(Q,0,.41),ge,ge-.076,.44,9,ce),m(o(Q,0,.41),o(Q,0,.43),ge-.076,0,.29,9,ce),X(Q,ge,.064,ce,5.71,Mt/2),c(9,we=>{let Me=f(Q,ge-.01,we+ce,.23);T(Me,.071),G(o(Me,0,.17),o(Me,0,-.17),.043,.89)}),M(o(Q,0,.49),ge*.91,ce,5.91,.083,.9,Mt/2)}),W(ae);break}case 96:{d(y=>{let I=Q=>l(o(n,y*1.16),1.16,(y>0?Mt:0)+y*so*Q),H=Q=>o(n,y*(1.17*Q+.91*Q*Q),.23*tt(Q*Mt)+1.55*Q,.33*tt(3*Q));X(o(n,y*1.16),1.16,.093,q,so*(1-ne)),c(14,(Q,ce,ge)=>{let we=u($,.11+.22*ge,.43+.23*ge),Me=p(I(ge),H(ge),we),Te=.13*tt(4*ge+V*3)+.19*tt(6*ge+V*1.6),qe=o(n,y*(1.31+2.49*ge+.31*tt(Mt*ge)),-1.63+4.38*ge+Te,-.84*tt(Mt*ge));s.feather(Me,p(I(ge+.086),qe,we),(.168+.061*tt(Mt*ge))*we,.29+.39*ge,y,V+ce*.79)}),E(Q=>H(Q*ne),.087*ne,.59,19),w(21,.067*ne,1,Q=>o(H(Q*ne),0,0,.074)),c(7,(Q,ce,ge)=>{let we=H(ge*ne);Z(o(we,0,0,.13),.128*ne,y*.53),R(we,o(we,y*.57*ne,-.41*ne,.33*ne),.156*ne,.106,y*.17)}),D(Q=>o(H(ne*(1-Q)),y*(.18+Q*.42),.41*tt(Mt*Q),-.19),.089*ne,3,q)}),X(n,.54,.051),Z(o(n,0,0,.19),.37,V*.31),z(n,.29),W(n);break}case 97:{let y=ne-.77*ue;d(I=>j([I*(2.86-1.91*y),1.36,0],I*Mt*.5,.92)),k([0,1.34,0],.58-.18*ne+.31*ue),O(1.18,.21),Y([0,2.17,0],1.24*ne,ue,V),c(11,(I,H)=>D(Q=>f([0,1.51,0],.43+.64*tt(Mt*Q),I+Q*4+V*2,Q*(2.21+.86*e(H))*ne),.218*ne,4,V+H)),W([0,1.31,0],2.34);break}case 98:{c(10,(y,I)=>{let H=f(h,2.42,y),Q=2.66*u($,.014*I,.31+.014*I);B(H,.14,Q);let ce=ge=>f(o(H,0,Q,0),-2.42*(1-sa(ge*Mt*.5)),y,(5.19-Q)*tt(ge*Mt*.5));E(ge=>ce(ge*ne),.092*ne,.66,26),w(26,.043,.91,ge=>o(ce(ge*ne),0,.094,0)),Z(ce(ne),.17*ne,y)}),i(n,1.67*ne,q),Z([0,5.12,0],.41*ne,q),c(6,y=>D(I=>f(ae,1.52-1.37*I,y+I*4+V,4.56*I),.188*ue,2,q+y)),G(ae,N,.21*ue,.93),W([0,5.19,0]);break}case 99:{b([0,2.14+.52*ee,0],Mt*(1-ne),1.26),d(y=>{P(2.44*y,.89,3.16,-1.31*y,V),B([2.47*y,.11,0],.164,4.39),D(I=>o(p([2.44*y,3.84,0],n,I),0,.42*tt(I*Mt),.62*tt(I*7)),.26*ne,3,y+V)}),Y([0,4.36-.61*ne,0],1.03,.22+ne*.65,V),G(ae,N,.39*ue,.66),i(ae,1.89*ne,V,Mt*.5),c(8,(y,I)=>D(H=>f(ae,(1.81-1.36*H)*ue,y+H*4+V,4.21*H*ue),.16*ue,4,V+I)),W(n,2.64);break}}}var Zl=[vr,gr,xr,br,wr],{sin:ta,cos:Pa,abs:kr,PI:Jo,min:zr,max:Mr}=Math,ya=2*Jo;function qr(s,t){let e=[2711,2732,2761,2778].includes(t.id)?cr(s,t):t.variant===32?fr(s,t):null,a=t.variant??0,{uni:o,detail:l,steps:f,globe:p,corona:c,capacity:d,triCap:n,positions:h,offset:w,amount:G,indices:M,verts:v,types:T,upload:m}=hr(s,t),A=ze=>{let ke=ta(ze*118.31+(t.seed??t.id)%104729*.07887)*43758.5453;return ke-Math.floor(ke)},S=A(0)*ya,k=t.seed!=null&&t.seed!==t.id,u=k?(A(51)-.5)*.51:0;s.rotation.y=k?(A(91)-.5)*.74:0,o.grain.value=S;let x=0,b=0,F=0,z=0,O=0,ie=0,ae=(ze,ke,se)=>Tr.MathUtils.smoothstep(ze,ke,se),N=(ze,ke=0,se=0,ye=0)=>[ze[0]+ke,ze[1]+se,ze[2]+ye],W=(ze,ke,se,ye=0)=>N(ze,ke*Pa(se),ke*ta(se),ye),U=(ze,ke,se,ye=0)=>N(ze,ke*Pa(se),ye,ke*ta(se)),E=(ze,ke,se)=>[ze[0]+(ke[0]-ze[0])*se,ze[1]+(ke[1]-ze[1])*se,ze[2]+(ke[2]-ze[2])*se],oe=(ze,ke)=>{for(let se=0;se<ze;se++)ke(se*ya/ze,se,se/ze)},X=ze=>{ze(-1),ze(1)},R=[0,2.52,0],Z=[0,.065,0];function D(ze,ke,se,ye,K=0){if(kr(se)<.002||ke<=1e-5)return;if(x+ze+2>=d)throw Error("Vault stroke budget exceeded: "+a);let pe=ye(0),te=pe;for(let J=0;J<=ze;J++){let re=J===ze?te:ye((J+1)/ze),he=x*6,de=x*8,me=J/ze,ve=ke*(1-K+K*4*me*(1-me));for(let xe=0;xe<2;xe++){let be=xe?1:-1,Se=he+xe*3,Ae=de+xe*4;h[Se]=te[0],h[Se+1]=te[1],h[Se+2]=te[2],w[Se]=re[0]-pe[0],w[Se+1]=re[1]-pe[1],w[Se+2]=re[2]-pe[2],G[Ae]=be,G[Ae+1]=be*ve,G[Ae+2]=me,G[Ae+3]=se}if(J<ze){let xe=x*6,be=x*2;M[xe]=be,M[xe+1]=be+1,M[xe+2]=be+2,M[xe+3]=be+2,M[xe+4]=be+1,M[xe+5]=be+3}else M.fill(2*x,x*6,x*6+6);x++,pe=te,te=re}}let _=(ze,ke,se=.034,ye=.83)=>D(1,se,ye,K=>K?ke:ze),B=(ze,ke,se=0,ye=ya,K=.035,pe=.8,te=0,J=0)=>D(Mr(6,Math.ceil(f*kr(ye)/ya)),K,pe,re=>{let he=se+re*ye;return N(ze,ke*Pa(he),ke*ta(he)*Pa(te),ke*ta(he)*ta(te))},J);function i(ze,ke,se=1){D(1,ke,-se,ye=>N(ze,0,(ye*2-1)*ke))}function r(ze,ke,se=1){i(ze,ke*4,.94*se),g(N(ze,0,-ke*1.34),N(ze,0,ke*1.34),.013,.018,ke,se)}function C(ze,ke,se,ye,K=.7,pe=5,te=0){if(se+ye<2e-4)return;if(b+pe*6>n)throw Error("Vault mesh budget exceeded: "+a);let J=ke[0]-ze[0],re=ke[1]-ze[1],he=ke[2]-ze[2],de=Math.hypot(J,re,he);if(de<1e-4)return;J/=de,re/=de,he/=de;let me=Math.hypot(J,re),ve=me>.001?-re/me:1,xe=me>.001?J/me:0,be=-he*xe,Se=he*ve,Ae=J*xe-re*ve,je,Be,Ie,Ce=(Le,De,Qe,gt)=>{let $t=b*3;v[$t]=Le[0]+De*Qe,v[$t+1]=Le[1]+De*gt,v[$t+2]=Le[2]+De*Ie,T[2*b]=K,T[2*b+1]=1,b++},$e=Le=>{let De=Pa(Le),Qe=ta(Le);je=ve*De+be*Qe,Be=xe*De+Se*Qe,Ie=Ae*Qe};for(let Le=0;Le<pe;Le++)$e(te+Le*ya/pe),Ce(ze,se,je,Be),Ce(ke,ye,je,Be),$e(te+(Le+1)*ya/pe),Ce(ke,ye,je,Be),Ce(ke,ye,je,Be),Ce(ze,se,je,Be),$e(te+Le*ya/pe),Ce(ze,se,je,Be)}function g(ze,ke,se,ye,K,pe=.7){let te=E(ze,ke,.44);C(ze,te,se,K,pe,6,t.loop?F:F*.61),C(te,ke,K,ye,pe*.94,6,t.loop?F:F*.61)}function Y(ze,ke,se=.14,ye=.76){C(ze,ke,se,.001,ye,5,F),_(ze,ke,se*.55,.36)}function j(ze,ke,se,ye){if(b+3>n)throw Error("Vault mesh budget exceeded: "+a);for(let K of[ze,ke,se])v.set(K,b*3),T[b*2]=ye,T[b*2+1]=1,b++}let P={uni:o,corona:c,detail:l,steps:f,random:A,seed:S,k:a,sub:N,polar:W,hor:U,lerp:E,each:oe,sides:X,o:R,floor:Z,stroke:D,line:_,arc:B,flare:i,gem:r,tube:C,spike:Y,solid:g,tri:j,globe:p,u:ae};Object.assign(P,mr(P)),Object.assign(P,ur(P));let{plate:V,hoop:$,leaf:q,rail:L,ribbon:le,crystal:ee,bloom:ne}=P,ue=(ze,ke,se=0)=>{B(ze,ke,0,ya,.11,.41,Jo/2),B(ze,ke*.88,se,5.1,.035,.9,Jo/2),ke>.2&&$(ze,.973*ke,.026*ke,0,ya,Jo/2)};function fe(ze,ke,se=1){let ye=a%3,K=.25*ta(F*1.77+a),pe=Pa(ke),te=ta(ke),J=(xe,be,Se=0)=>{let Ae=xe*Pa(K)-Se*ta(K);return N(ze,se*(Ae*pe-be*te),se*(Ae*te+be*pe),se*(xe*ta(K)+Se*Pa(K)))},re=ye===2?1.13:ye===1?.93:1,he=[[-1,0,.98],[-.76,.66,.63],[-.38,.86,.92],[-.27,.52,.09],[.27,.52,.78],[.38,.86,.36],[.76,.66,.99],[1,0]],de=[[-.95,.148],[-.76,.242],[-.56,.216],[-.49,ye===1?.155:.196],[.97,.153],[1.44,.119],[1.78,0]],me=(xe,be)=>{v.set(xe,b*3),T[b*2]=-be,T[b*2+1]=1,b++};X(xe=>{let be;for(let[Be,Ie]of de){let Ce=he.map(([$e,Le])=>J($e*re*Ie,Be,Le*Ie*.42*xe));if(be)for(let $e=0;$e<7&&b+6<=n;$e++){let Le=he[$e][2];me(be[$e],Le),me(Ce[$e],Le),me(Ce[$e+1],Le),me(Ce[$e+1],Le),me(be[$e+1],Le),me(be[$e],Le)}be=Ce}let Se=J(.59*xe,-.66),Ae=J(.42*xe,-.87),je=J(.29*xe,-.92);C(J(0,-.96),je,.137*se,.102*se,.49,6),C(je,Ae,.106*se,.071*se,.72,6),C(Ae,Se,.103*se,0,.79,5),C(je,J(.32*xe,-.63),.081*se,.009*se,.82,4),C(Ae,J(.51*xe,-1.07),.073*se,.001*se,.62,5),_(J(.13*xe,-.96,.14),J(.39*xe,-.89,.09),.018*se,.93),r(J(.41*xe,-.86,.079),.044*se,.8);for(let Be=0;Be<4;Be++){let Ie=de[Be+2],Ce=de[Be+3];_(J(Ie[1]*re*xe,Ie[0]),J(Ce[1]*re*xe,Ce[0]),.016*se,.55)}if(l)for(let Be=0;Be<7;Be++){let Ie=-1.57+Be*.079;_(J(-.056,Ie,.049*xe),J(.056,Ie+.059,.05*xe),se*.012,.57)}}),C(J(0,-1.69),J(0,-.96),.065*se,.086*se,-.15,8);for(let xe of[-1.63,-1.56,-1.15,-1.08])C(J(0,xe),J(0,xe+.031),.09*se,.09*se,.61,9);C(J(0,-1.89),J(0,-1.73),.001*se,.13*se,.55,6),C(J(0,-1.73),J(0,-1.62),.13*se,.053*se,.81,6),C(J(0,-1.16),J(0,-.92),0,.211*se,.44,6),C(J(0,-.92),J(0,-.53),.211*se,.002*se,.68,6),r(J(0,-1.74,.117),.054*se),r(J(0,-.91,.198),.108*se);let ve=(xe,be)=>J(xe*re,be,.047-be*.011);if(_(ve(0,.39),J(0,1.58,.027),.021*se,.6),l)for(let xe=0;xe<6;xe++){let be=-.52+.148*xe,Se=xe%2?1:-1;_(ve(0,be),ve(.035*Se,be+.047),.015*se,.9),_(ve(.035*Se,be+.047),ve(0,be+.109),.014*se,.9),_(ve(-.033*Se,be+.089),ve(.028*Se,be+.037),.013*se,.9)}i(J(0,1.78),.32*se,.52+.34*ta(F*5))}function y(ze,ke){C(N(ze,0,-.8*ke),N(ze,0,.78*ke),.12*ke,.06*ke,.68),V(N(ze,0,.4*ke),ke*.42,.068*ke),B(N(ze,0,ke),ke*.18,0,ya,.056,1),X(se=>{let ye=N(ze,0,-.76*ke),K=N(ze,.64*se*ke,-.4*ke);C(ye,K,.13*ke,.06*ke,.75),Y(N(K,-.18*ke*se,-.07*ke),N(K,.057*se*ke,.24*ke),.135*ke)})}function I(ze,ke,se){V(ze,ke,.54*ke,se,.34);for(let ye=0;ye<5;ye++){let K=N(ze,-.12*ta(se)*(ye-2),.12*Pa(se)*(ye-2),.41*ke);_(W(K,-ke*.78,se),W(K,ke*(.55+.18*ta(ye)),se),.023)}}let H=ze=>ze-Math.floor(ze),Q=[0,.41,0],ce=[0,4.84,0],ge=[-2.32,2.5,0],we=[2.32,2.5,0],Me=(ze,ke)=>{r(ze,ke),_(N(ze,-ke*2),N(ze,ke*2),ke*.14,1.08)},Te=(ze,ke,se)=>oe(5,ye=>q(ze,W(ze,ke,ye+se),ke*.164,.08*ke,.36,.91)),qe=(ze,ke)=>{let se=[0,ke,0];C(se,N(se,0,.19),ze,ze*.91,.38,16),C(N(se,0,.19),N(se,0,.2),ze*.91,0,.27,16),ue(N(se,0,.21),ze*.86,F)},Pe=ns(a),Ve=$o[a];function _e(ze,ke=1.5){if(Ve)dr(P,ze,(z-Pe)*t.duration,ke,Ve[1]);else{o.spark.value.set(...ze);let se=Math.exp(-((z-Pe)**2)*119);i(ze,ke*(1+se*.54),se*1.12)}}let We=Zl[Math.floor(a/20)];return Object.assign(P,{ring:ue,sword:fe,anchor:y,tablet:I,pin:Me,star:Te,pedestal:qe,cycle:H,low:Q,up:ce,left:ge,right:we,pulse:_e,pivot:Pe}),(ze,ke=0,se=0)=>{z=t.loop?H(ze/t.duration):zr(1,Mr(0,ze/t.duration)),F=t.loop?ya*z:ze,O=ke,ie=se;let ye=t.loop?1:ae(z,0,.127)*(1-ae(z,.825,1));o.life.value=ye,o.now.value=F,o.phase.value=z,o.force.value.set(O,ie),o.spark.value.set(0,2.47,0),o.strength.value=0,o.age.value=-1,x=b=0;let K=ya*z,pe=ae(z,Pe*.42,Pe),te=ae(z,Pe,zr(.94,Pe+.283));Object.assign(P,{t:F,h:z,w:K,v:ta(K),z:Pa(K),wx:O,wz:ie,a:ae(z,.025,Pe*.58),b:pe+u*pe*(1-pe),c:te-u*te*(1-te),d:ae(z,.73,.96),lag:z-Pe,kick:z<Pe?0:ta((z-Pe)*36)*Math.exp(-12*(z-Pe))}),e?e(F,O,ie,P):We(P),m(x,b)}}import*as lt from"three";function Ar(s,t){let e=(t.impactX||0)*2,a=2.73+(t.impactY||0)*2,o=new lt.Vector3(e,a,Number.isFinite(t.impactZ)?t.impactZ:0),l=new lt.Vector3(0,0,1);if(!["impact","break"].includes(t.shieldMode))return{p:o,n:l};let f=new lt.Vector3,p=new lt.Triangle,c=s.attributes.position,d=s.index.array,n=new lt.Ray(new lt.Vector3(e,a,11),new lt.Vector3(0,0,-1)),h=Number.isFinite(t.impactZ),w=1/0,G=-1/0,M=o.clone();for(let v=0;v<d.length;v+=3)if(p.a.fromBufferAttribute(c,d[v]),p.b.fromBufferAttribute(c,d[v+1]),p.c.fromBufferAttribute(c,d[v+2]),!h&&n.intersectTriangle(p.a,p.b,p.c,!1,f))f.z>G&&(M.copy(f),G=f.z,p.getNormal(l));else if(G===-1/0){p.closestPointToPoint(o,f);let T=f.distanceToSquared(o);T<w&&(M.copy(f),w=T,p.getNormal(l))}return l.lengthSq()<.1&&l.set(0,0,1),l.dot(new lt.Vector3(M.x,M.y-2.2,M.z*1.8))<0&&l.negate(),!h&&l.z<0&&l.negate(),{p:M,n:l}}var Qo=`
  uniform float seconds,span,reach,stamp;
  uniform vec3 ink,middle,pearl;
  uniform vec2 gust;
  varying vec4 settings;
  varying vec3 posView,localCoord;
  float noise1(float x){return fract(sin(x*1.39+stamp)*313.26);}
  float cap(float x){return clamp(x,0.,1.);}
  const float TAU=6.28318530718;
`,Sr=`
  attribute vec4 originTime,axisPower;
  attribute float order;
  vec3 axisX(vec3 n){
    return normalize(cross(abs(n.y)>.96?vec3(1.,0.,0.):vec3(0.,1.,0.),n));
  }
  void submit(vec3 world){
    posView=(modelViewMatrix*vec4(world,1.)).xyz;
    gl_Position=projectionMatrix*vec4(posView,1.);
  }
`,Kl=Qo+Sr+`
  void main(){
    float t=seconds-originTime.w;
    float x=noise1(order),y=noise1(order+9.3),z=noise1(order*3.4+45.7);
    float power=axisPower.w,age=t-.124*y*y;
    float life=.5+.68*y+.28*min(1.59,power);
    if(age<0.||age>life){gl_Position=vec4(0.,0.,-2.,1.);return;}
    vec3 n=axisPower.xyz,u=axisX(n),v=cross(n,u);
    float turn=TAU*x;
    vec3 ray=u*cos(turn)+v*sin(turn);
    float arc=1.38*z-.46;
    vec3 direction=normalize(ray+n*arc);
    float force=(1.1+4.4*y)*pow(power,.69);
    vec3 speed=direction*force;
    speed.y+=.88;
    float flight=1.-exp(-2.16*age);
    vec3 center=originTime.xyz+speed*(flight*.76)*reach;
    center.xz+=gust*.077*age*age;
    center.y-=3.78*age*age;
    float opacity=smoothstep(.0,.034,age)*(1.-smoothstep(.41,1.,age/life));
    opacity*=smoothstep(.03,.24,center.y)*(1.-smoothstep(.936,1.,seconds/span));
    float size=(.016+.103*z*z)*(.59+.45*power)*sqrt(opacity);
    float a=turn+age*(z*8.-4.);
    vec3 W=normalize(direction+.38*cos(a*3.)*n);
    vec3 U=axisX(W),V=cross(W,U);
    vec2 foot=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*vec2(.91,.42);
    vec3 loc=W*(position.z*2.35)+U*foot.x+V*foot.y;
    localCoord=position;
    settings=vec4(opacity,age,x,y);
    submit(center+loc*size);
  }
`,Jl=Qo+`
  void main(){
    vec3 n=normalize(cross(dFdx(posView),dFdy(posView))+vec3(.000001));
    vec3 eye=normalize(-posView);
    float fres=pow(max(0.,1.-abs(dot(n,eye))),2.);
    float shine=pow(abs(dot(normalize(eye+vec3(-.31,.86,.54)),n)),21.);
    float seam=exp(-19.*min(abs(localCoord.x),abs(localCoord.y)));
    float core=exp(-settings.y*4.6);
    vec3 base=mix(ink,middle,.16+.52*abs(n.y)+.24*settings.w);
    vec3 c=base*(.58+1.3*fres)+pearl*(core*.83+.27*seam+shine*2.81);
    gl_FragColor=vec4(c,settings.x*.92);
    #include <colorspace_fragment>
  }
`,Ql=Qo+Sr+`
  void main(){
    float t=seconds-originTime.w;
    float power=axisPower.w;
    float u=cap(t/(.57+.32*power));
    if(u<=0.||u>=1.){gl_Position=vec4(-2.,-2.,0.,1.);return;}
    vec3 n=axisPower.xyz,U=axisX(n),V=cross(n,U);
    float a=(1.-exp(-u*3.8))*reach;
    float front=(.94+1.52*power)*a;
    float warp=sin(dot(position,vec3(4.,12.,7.))+order-4.*u);
    warp+=.57*sin(dot(position,vec3(12.,-7.,15.))+2.*u+order);
    warp+=.27*cos(29.*position.y+12.*position.z-3.*u);
    vec3 d=U*position.x+V*position.y+n*position.z*.69;
    vec3 at=originTime.xyz+(d*(1.+warp*.066*u)+n*.16)*front;
    at.xz+=gust*.046*u*u;
    localCoord=position;
    settings=vec4(u,power,warp,smoothstep(.0,.14,at.y));
    submit(at);
  }
`,e1=Qo+`
  void main(){
    float t=settings.x;
    vec3 n=normalize(cross(dFdx(posView),dFdy(posView))+vec3(.00001));
    float shell=1.-abs(dot(normalize(-posView),n));
    float thickness=smoothstep(.08,.99,shell);
    float folds=sin(18.*localCoord.z+settings.z*1.47+t*7.)*.5+.5;
    float lobe=exp(-abs(localCoord.z-.07-.055*settings.z)*13.);
    float spark=pow(folds,6.)*thickness;
    float scattering=.21*shell+.34*lobe+.43*thickness+spark*.55;
    float life=smoothstep(.0,.052,t)*(1.-smoothstep(.11,.96,t));
    float exposure=settings.y*life*settings.w*(1.-smoothstep(.936,1.,seconds/span));
    vec3 col=mix(ink,middle,.47+.41*folds)+pearl*(.32*spark+.76*lobe+.26*thickness);
    gl_FragColor=vec4(col,cap(scattering*exposure*.73));
    #include <colorspace_fragment>
  }
`;function Pr(s,t,e,a){let o=t.quality==="eco"?3:t.lod|0;if(!e.length)return()=>{};let l=lt.MathUtils.clamp(t.spall??1,0,2)*(t.density??1)*[1,.74,.46,.24][o],f=G=>({value:G}),[p,c,d]=t.colors.map(G=>f(new lt.Color(G))),n={...a,seconds:f(0),stamp:f((t.seed??t.id)%101*.013),gust:f(new lt.Vector2),span:f(t.duration),reach:f(t.shockRadius??1),ink:p,middle:c,pearl:d},h=[];function w(G,M,v,T,m){let A=[],S=[],k=[],u=0;for(let{point:z,n:O,at:ie,power:ae}of e){let N=m?1:Math.round((18+51*ae)*l);for(let W=0;W<N;W++)A.push(...z,ie*t.duration),S.push(...O,ae),k.push(u++)}let x=new lt.InstancedBufferGeometry().copy(M);M.dispose(),x.instanceCount=k.length;for(let[z,O,ie]of[["originTime",A,4],["axisPower",S,4],["order",k,1]])x.setAttribute(z,new lt.InstancedBufferAttribute(new Float32Array(O),ie));let b=new lt.ShaderMaterial({uniforms:n,transparent:!0,side:lt.DoubleSide,forceSinglePass:!0,depthWrite:!1,blending:m?lt.AdditiveBlending:lt.NormalBlending,vertexShader:v,fragmentShader:T}),F=new lt.Mesh(x,b);F.frustumCulled=!1,F.name=G,F.renderOrder=m?6:7,s.add(F),h.push(F)}return o<3&&w("Compression shell",new lt.SphereGeometry(1,[48,32,20][o],[28,20,12][o]),Ql,e1,!0),l>0&&w("Refractive spall",new lt.OctahedronGeometry(1),Kl,Jl,!1),(G,M,v)=>{let T=e.some(m=>G>=m.at*t.duration&&G<m.at*t.duration+1.86);for(let m of h)m.visible=T;n.seconds.value=G,n.gust.value.set(M,v)}}function Fr(s,t,e,a,o){let l=s(t,`
    attribute float part;
    void main(){
      P=position;tile=uv;groupID=part;
      vec3 center=vec3(0.,2.71,0.);
      vec3 v=center+(P-center)*vec3(.972,.972,.935);
      ${e?"":"v.z-=.178;"}
      gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
    }`,`
    float band(float p,float w){return 1.-smoothstep(w,w+fwidth(p)+.003,abs(p));}
    void main(){
      vec2 uv0=P.xy-vec2(0.,2.73);
      float r=length(uv0);
      float theta=atan(uv0.y,uv0.x+.00001);
      float dist=length(P-site);
      float front=step(0.,hit)*force*exp(-abs(dist-max(0.,hit)*5.1*reach)*3.1)*exp(-max(0.,hit)*1.6);
      float depth=.5+.5*cos(P.x*5.-clock+P.z*4.2);
      vec2 margin=min(tile,1.-tile);
      float border=${e?"margin.y":"min(margin.x,margin.y)"};
      float weave=sin(P.y*8.46+P.z*3.1+depth*2.-clock*2.);
      float lobe=sin(theta*8.+clock);
      float d=r-1.42-.35*lobe;
      float mark=band(d,.012)+band(abs(d)-.115,.005);
      float outline=band(border-.028,.003)+.66*band(border-.046,.003);
      float nodes=band(abs(sin(theta*16.+clock*2.)),.081)*exp(-abs(d)*4.7);
      float flow=.36+.64*pow(.5+.5*weave,3.);
      float damage=smoothstep(.15,.83,crack)*exp(-dist*.84);
      float fade=shine*(1.-damage);
      ${a?"fade*=smoothstep(.0,.3,build-.64*P.y/6.);":""}
      ${o?"fade*=1.-smoothstep(.07,.53,fracture);":""}
      vec3 tint=mix(a,b,.42+.3*depth);
      float glass=.034+flow*.073+front*.22;
      float light=.15*outline+${e?".047":".19"}*mark+.33*nodes;
      gl_FragColor=vec4(tint+c*light,fade*sat(light+glass));
      #include <colorspace_fragment>
    }`,2);l.name="Subsurface inlay"}var Cr=`
  vec3 curve(float s,float lane){
    vec3 n=surfaceNormal;
    vec3 U=normalize(cross(abs(n.y)>.94?vec3(1.,0.,0.):vec3(0.,1.,0.),n));
    vec3 V=cross(n,U);
    float turn=lane*2.4+s*15.-clock*3.;
    float swirl=step(.5,lane)*(.11+.043*lane)*sin(s*2.14);
    float side=mod(floor(seed),2.)<.5?-1.:1.;
    vec3 offset=U*(side*4.17*s)+V*(1.15*s+.46*sin(2.81*s))+n*3.51*s;
    offset+=swirl*(U*cos(turn)+V*sin(turn));
    return site+offset;
  }
`,Vr=Cr+`
  attribute float instanceKey;
  varying vec4 ray;
  void main(){
    float lane=instanceKey;
    float t=1.+hit*.98;
    float f=t*(.54+.46*t);
    float along=max(.0,1.-f+(1.-uv.x)*.54);
    float flare=step(lane,.1);
    float span=mix(.029,.196,flare)*(.17+.83*uv.x);
    vec3 center=curve(along,lane);
    vec3 dir=mat3(modelViewMatrix)*(curve(along+.003,lane)-center);
    vec4 mv=modelViewMatrix*vec4(center,1.);
    mv.xy+=normalize(vec2(-dir.y,dir.x)+vec2(.0001))*span*position.y*length(modelViewMatrix[0].xyz);
    gl_Position=projectionMatrix*mv;
    float opacity=smoothstep(-1.04,-.73,hit)*(1.-smoothstep(.0,.22,hit));
    ray=vec4(uv.x,position.y,opacity*sat(force),flare);
  }
`,Ir=`
  varying vec4 ray;
  void main(){
    float core=exp(-abs(ray.y)*8.);
    float edge=1.-smoothstep(.21,.98,abs(ray.y));
    float brightness=ray.z*pow(ray.x,1.43);
    vec3 color=mix(c,b,.48)*(.77+.73*core)+c*core*.75;
    gl_FragColor=vec4(color,brightness*edge*(.57+ray.w*.38));
    #include <colorspace_fragment>
  }
`,jr=Cr+`
  attribute float layerIndex;
  varying vec3 localView;
  varying vec3 enamel;
  void main(){
    float t=1.+hit*.98;
    float f=t*(.54+.46*t);
    float along=max(.0,1.-f);
    float alpha=smoothstep(-1.04,-.73,hit)*(1.-smoothstep(.0,.089,hit));
    float size=alpha*(.54+.46*sat(force));
    float z=uv.y;
    float vane=step(.5,layerIndex);
    float tail=mix(.88,1.29,vane);
    vec3 dir=normalize(curve(along+.001,.0)-curve(along,.0)+vec3(.00001));
    vec3 U=normalize(cross(abs(dir.y)>.94?vec3(1.,0.,0.):vec3(0.,1.,0.),dir));
    vec3 V=cross(dir,U);
    float phi=6.2831853*uv.x;
    float turn=layerIndex*2.094395+clock*2.7+z*2.12;
    vec3 radial=cos(turn)*U+sin(turn)*V;
    vec3 side=cross(dir,radial);
    float taper=pow(max(0.,sin(3.1415926*z)),.63);
    vec3 core=.126*(U*cos(phi)+V*sin(phi))*taper*min(1.,z*3.);
    vec3 blade=taper*(radial*(.071+.18*z+.055*cos(phi))+side*.022*sin(phi));
    vec3 p=curve(along,.0)+size*(mix(core,blade,vane)+dir*tail*z);
    localView=(modelViewMatrix*vec4(p,1.)).xyz;
    enamel=vec3(z,vane,alpha);
    gl_Position=projectionMatrix*vec4(localView,1.);
  }
`,Br=`
  varying vec3 localView;
  varying vec3 enamel;
  void main(){
    vec3 N=normalize(cross(dFdx(localView),dFdy(localView))+vec3(.00001));
    float rim=pow(1.-sat(abs(dot(normalize(-localView),N))),2.);
    float rings=exp(-78.*abs(fract(enamel.x*5.)-.46));
    float spec=pow(abs(dot(N,normalize(-localView)+vec3(-.2,.3,.1))),12.);
    vec3 metal=mix(a,b,.19+.45*rim)+c*(.26+min(1.,spec)+rings);
    vec3 energy=mix(b,c,.52+.29*rim)*(.87+rim*.81+rings);
    gl_FragColor=vec4(mix(energy,metal,enamel.y),enamel.z*sat(force)*(gl_FrontFacing?.79:.28));
    #include <colorspace_fragment>
  }
`;import*as ct from"three";var{sin:Ct,cos:bt,PI:ba,abs:mo,sqrt:$r,pow:Lr}=Math,io=2*ba,ua=(s,t,e)=>[t*Ct(s),e,t*bt(s)],uo=(s,t,e)=>[t*Ct(s),2.85+t*bt(s),e],Ha=(s,t,e,a)=>[t*bt(s)+a*Ct(s),e,a*bt(s)-t*Ct(s)],_r=(s,t)=>bt(ba/t)/bt(s%(io/t)-ba/t),es=[1,1,1,1,1,1,2,1,5,12,16,6,6,1,8,2,1,3,2,1,1,2,20,4,8,1,7,1,6,1,9,1,8,8,2,12,1,8,1,24];function qs(s,t,e,a){let o=t*2-1,l=e*2-1,f=io*t,p=io*e,c=5.1*e+.14,d=es[s],n=io*a/d,h=a?1:-1;switch(s){case 0:return uo(f,e*2.52,.83*(1-e*e));case 1:return[o*2.21*Lr(e+.001,.61)*(1+.17*Ct(ba*e)),c+.28*e*bt(o*ba*2),1-.91*mo(o)];case 2:return[3.7*o,c,.13*(1-o*o)];case 3:case 34:return ua(f,(3.66-a*.6)*bt(e*1.57),.04+(3.87-a*.46)*Ct(e*1.57));case 4:return ua(f,2.77*bt(l*1.57),2.84+2.77*Ct(l*1.57));case 5:return ua(f,2.38,c);case 6:return[h*(.12+3.46*t),.47+3.48*e+1.6*t-.55*t*mo(Ct(6*t*ba))*(1-e),.62-1.6*t*t];case 7:return[2.26*o,.11+e*(3.25+2.2*$r(1-o*o)),.5-.44*o*o];case 8:return Ha((a-2)*.516,o*.78*(1-.46*Lr(mo(l),6)),.18+c-mo(a-2)*.28,2.9+.08*bt(o*2));case 9:return[(a-5.5)*.62+.37*o*(1-e**7)+.42*e,.07+(4.5+.91*bt(a*2.8))*e,.4*bt(a*4)+.32*(1-mo(o))];case 10:return ua(n+o*.094,1.3+1.43*Ct(ba*e),c);case 11:return Ha(n,o*1.5,c*.84,2.64);case 12:return a<4?Ha(n*1.5,o*2.1,c*.82,2.1):[2.1*o,a===4?.12:4.29,2.1*l];case 13:return ua(f,.82+1.86*l*l,c);case 14:return Ha(n,o*1.45*Ct(e*ba),c,.68+1.88*Ct(ba*e)-.55*o*o);case 15:return ua(n+e*io*1.59,2.35+.24*bt(o*1.57),.64+4.5*e+.63*o);case 16:return ua(f,2.32+.94*Ct(p),2.51+.94*bt(p));case 17:return Ha(n,Ct(f)*2.85,2.92+2.85*bt(f),.34*l);case 18:return[h*t*3.23,c-.76*t,2.24-3.54*t];case 19:return uo(f,(2.43+.32*bt(12*f))*e,.4*(1-e));case 20:return ua(o*1.52,2.97+.39*bt(e*ba),c+.21*Ct(6*o)*e);case 21:return[h*(.23+2.71*Ct(e*ba)*(1-.28*t)-1.12*t*Ct(e*ba)),c,.33*Ct(p)+t*.47];case 22:return ua(n+o*.15*(1-e**4),2.28+.81*e,.12+e*(a%2?3.47:5.33));case 23:return Ha(n,o*3.03*(1-e),c,3.03*(1-e));case 24:return Ha(n*2,o*2.4*(1-e),2.79+(a<4?-1:1)*2.67*e,2.4*(1-e));case 25:return ua(f,.72+2.99*e*e*e,.07+4.36*Ct(e*2.12));case 26:return[o*2.6,.59+4.43*(1-(a+e)/7)+.31*bt(o*1.54),1.37-.86*o*o+.48*e];case 27:return uo(f,_r(f,8)*2.81*e,-.9*(1-e)**2);case 28:return Ha(n,1.34*o,.11+e*(5.83-1.94*mo(o)**1.39),2.44+.08*bt(o*3));case 29:return ua(f+3*e,.65+2.67*$r(e),c+.53*e*Ct(3*f));case 30:return[2.5*Ct(o*1.54),.12+4.25*bt(o*1.54),(a-4)*.69+.22*l];case 31:return ua(f,2.33+l*bt(f*.5),2.85+l*Ct(f*.5)+1.15*bt(f));case 32:return[3.37*o,.41+a*.62+.28*l,.36*l+.52*(1-o*o)];case 33:return a===0?uo(f,1.06*e,.52*(1-e*e)):[1.95*Ct(io*a/7)+.85*e*Ct(f),2.91+1.95*bt(io*a/7)+.85*e*bt(f),-.25+.38*(1-e*e)];case 35:return[(a-5.5)*.61+.57*Ct(f)*(1-e**6),.07+(4.42+.87*Ct(a*7))*e,.48*bt(a*2.1)+e+.59*bt(f)*(1-e**6)];case 36:return ua(f,3.56*e,4.92-2.37*e*e+.23*e*bt(12*f));case 37:return uo(n+t*.779+.95*e,.37+e*2.31,.46*t);case 38:return[3.38*o,.11+2.49*(1-bt(e*3.89)),2.51*Ct(e*3.89)+.34*bt(o*4)];case 39:return uo(n+t*.256,(.01+2.73*e)*_r(n+t*.256,8),.64*(1-e))}}function t1(s,t){let e=es[s],a=new ct.BufferGeometry,o=[],l=[],f=[],p=[],c=[1,.72,.48,.29][t]||1,d=Math.max(6,Math.ceil(c*(s===35?10:s===33?46:112/Math.sqrt(e)))),n=Math.max(4,Math.ceil(c*(s===16?48:32/Math.sqrt(e)+9)));for(let h=0;h<e;h++){let w=o.length/3;for(let G=0;G<=n;G++)for(let M=0;M<=d;M++){let v=M/d,T=G/n;o.push(...qs(s,v,T,h)),l.push(v,T),f.push(h);let m=w+G*(d+1)+M;G*M&&p.push(m-1,m-d-2,m,m,m-d-2,m-d-1)}}return a.setAttribute("position",new ct.Float32BufferAttribute(o,3)),a.setAttribute("uv",new ct.Float32BufferAttribute(l,2)),a.setAttribute("part",new ct.Float32BufferAttribute(f,1)),a.setIndex(p),a}var Dr=`
uniform float clock,cycle,crack,hit,force,shine,seed,build,fracture;
uniform vec3 a,b,c,site,surfaceNormal;
uniform float reach;
uniform vec2 flow,target;
varying vec3 P;
varying vec2 tile;
varying float groupID;
float sat(float v){return clamp(v,0.,1.);}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
mat2 rot(float v){return mat2(cos(v),sin(v),-sin(v),cos(v));}
`,Gr=["float plate=0.36*edge+.57*cellLight;float trim=smoothstep(.64,.79,cellLight)*.16;",`float z=radius*3.; float orbit=fract(z-.2);
   float letters=abs(sin(theta*30.+floor(z)*43.+sin(clock))*sin(z*16.+sin(theta*27.)*2.6));
   float plate=.82*exp(-abs(orbit-.12)*43.)+.54*smoothstep(.55,.69,letters)*smoothstep(.0,.13,.29-abs(orbit-.58));
   float trim=.78*exp(-abs(length(p)-1.9)*69.)+.19*cellLight;`,`float lines=sin(14.*P.y+sin(P.x*1.72+clock)*2.+sin(P.z*3.-clock)+clock*3.);
   float plate=.39*pow(.5+.5*lines,4.)+.24*pow(.5+.5*cos(P.y*71.+lines*4.-clock*4.),7.);
   float trim=.35*edge;`,`float diamonds=abs(fract((P.x+P.z+P.y)*2.)-.5)+abs(fract((P.x+P.z-P.y)*2.)-.5);
   float plate=.82*exp(-diamonds*9.)+.36*exp(-abs(diamonds-.48)*43.);
   float trim=.48*edge+pow(.5+.5*cos(P.y*12.+clock),14.)*.5;`,`float plate=.19+.31*id+.47*cellLight+.25*sin(2.*theta+P.y*2.+clock);
   float trim=pow(sat(dot(normal,normalize(vec3(sin(clock),.8,.47)))),5.)*.9;`,`float lines=.5+.5*cos(theta*12.+radius*8.+sin(3.*P.y+clock)*3.+4.*clock);
   float plate=.65*pow(lines,5.)+.17*step(.46,lines);float trim=.35*cellLight+.32*edge;`],Nr=["P.y*.36+.083*floor(field.x)+.026*field.y","radius*.67+theta*.31830989","P.y*.51+.087*sin(P.x*2.7+P.z+clock)","(P.x+P.z)*.37+abs(P.y-2.67)*.31","P.y*.26-P.x*.42+.075*id","theta*.47746483+radius*.44+.061*sin(3.*P.y-clock)"];function Ur(s,t){let e=t.variant,a=t.lod>=2,o=!t.shieldMode||t.shieldMode==="still",l=t.shieldMode==="impact",f=t.shieldMode==="break",p=t.shieldMode==="raise",c=t.finish??0,d=t.duration||6,n=[0,3,4,5,13,16,17,19,25,27,29,31,33,34,35,36].includes(e),h=U=>({value:U}),w={build:h(1),fracture:h(0),clock:h(0),cycle:h(0),crack:h(0),shine:h(0),hit:h(-1),force:h(t.force??1),seed:h((t.seed??t.id??0)%999*.313),flow:h(new ct.Vector2),target:h(new ct.Vector2((t.impactX??0)*2,(t.impactY??0)*2)),a:h(new ct.Color(t.colors[0])),b:h(new ct.Color(t.colors[1])),c:h(new ct.Color(t.colors[2]))},G=t1(e,t.lod),{p:M,n:v}=Ar(G,t);w.site=h(M),w.surfaceNormal=h(v),w.reach=h(t.shockRadius??1);function T(U,E,oe,X){let R=new ct.ShaderMaterial({uniforms:w,transparent:!0,side:ct.DoubleSide,depthWrite:!1,forceSinglePass:!0,blending:ct.AdditiveBlending,vertexShader:Dr+E,fragmentShader:Dr+oe}),Z=new ct.Mesh(U,R);return Z.userData.pickShield=X===4,Z.frustumCulled=!1,Z.renderOrder=X,s.add(Z),Z}let m=T(G,`
    varying vec3 viewer;
    attribute float part;
    void main(){
      P=position;tile=uv;groupID=part;
      // Rigid in world space. Only released fragments can separate.
      vec3 pos=P;
      ${e===39&&(o||t.shieldMode==="powered")?"pos.xy+=(P.xy-vec2(0.,2.73))*(.21+hash(vec2(part))*.32)*crack*crack;pos.z+=sin(part*53.)*crack;":""}
      vec4 mv=modelViewMatrix*vec4(pos,1.);
      viewer=-mv.xyz*mat3(modelViewMatrix);
      gl_Position=projectionMatrix*mv;
    }`,`
    varying vec3 viewer;
    float glow(float d,float width){return width/(abs(d)+width);}
    void main(){
      vec2 p=P.xy-vec2(0.,2.73);
      vec3 normal=normalize(cross(dFdx(P),dFdy(P))+vec3(.000001));
      vec3 eye=normalize(viewer);
      float fres=pow(max(0.,1.-abs(dot(normal,eye))),2.);
      vec3 reflected=reflect(-eye,normal);
      float sky=smoothstep(-.3,.7,reflected.y);
      float sun=pow(sat(dot(normalize(vec3(-.31,.53,.74)),reflected)),17.);
      float gleam=exp(-abs(reflected.y+.12+reflected.x*.23)*12.);
      float rim=exp(-abs(reflected.x-.79)*19.);
      float radius=length(p)+.0001,theta=atan(p.y,p.x+.00001);
      vec2 field=vec2(P.x+P.z*.577,P.y-P.z*.352)*2.65;
      vec2 scale=vec2(1.,1.732);
      vec2 g=mod(field,scale)-scale*.5,h=mod(field+scale*.5,scale)-scale*.5;
      vec2 q=dot(g,g)<dot(h,h)?g:h;
      float id=hash(floor((field-q)*3.+seed));
      q=abs(q);
      float hexd=.5-max(dot(q,vec2(.5,.866)),q.x);
      float cellLight=exp(-abs(hexd)*32.)*(.44+.36*sin(id*55.+clock*2.+P.y));
      vec2 sides=min(tile,1.-tile)/max(fwidth(tile),vec2(.0001));
      float edge=${!o&&n?e===16?"0.":"exp(-.81*sides.y)":"exp(-.81*min(sides.x,sides.y))"};
      ${Gr[t.finish]||Gr[0]}
      vec3 offset=P-site;
      radius=length(offset)+.0001;
      theta=atan(offset.y,offset.x+.00001);
      float age=max(hit,0.);
      float ring=step(0.,hit)*exp(-age*1.67)*force;
      float shockDistance=radius/max(.25,reach);
      float front=shockDistance-age*6.4;
      float ignite=ring*exp(-abs(front)*3.6);
      float shock=ring*(1.06*glow(front,.071)+.56*glow(shockDistance-age*4.,.12)+1.71*exp(-radius*3.3));
      shock+=ignite*(.61*cellLight+.36*plate+.19*id)+ring*cellLight*glow(front+.71,.16);
      float relight=${l?"smoothstep(.61,.79,cycle)*(1.-smoothstep(.89,.99,cycle))":"0."};
      shock+=relight*glow(radius-16.*(.96-cycle),.134)*(.4+.58*cellLight);
      float damage=crack*smoothstep(-.6,.25,age*8.*reach-radius);
      float split=0.;
      if(damage>.001){
        float w=theta*2.069+seed+.096*sin(9.*radius+theta*7.)+.083*sin(19.*radius+theta*3.);
        float d=abs(fract(w)-.5)*radius;
        float crackLine=glow(d,.012+.24*min(.068,fwidth(d)))*smoothstep(1.3,1.9,damage+hash(vec2(floor(w),seed))+.6-.13*radius);
        float fissure=1.-smoothstep(.009,.058,hexd);
        split=damage*(crackLine*2.6+fissure*.56*step(.45,id));
        if(id>.94-.18*damage && hexd>.022 && radius<3.6*damage && age>.25+id*.43)discard;
      }
      float edgeGlint=(.13+.41*fres)*gleam+.35*sun+.13*rim;
      float bright=.057+.57*plate+.53*trim+.71*edge+.38*fres+.095*id+shock+split;
      bright+=.055*sky+edgeGlint+.33*cellLight*edgeGlint;
      float visibility=1.;
      ${o?"":`
      // Short bright leading rail, a broader wake, and a counter-flow in
      // the cell boundaries. Each finish has its own propagation direction.
      float path=${Nr[c]||Nr[0]};
      float band=abs(fract(path-2.*cycle+.5)-.5);
      float lead=1.-smoothstep(.007,.036+min(.045,fwidth(path)),band);
      float trail=exp(-14.*band);
      float runner=pow(.5+.5*cos(6.283185*(tile.x+tile.y+groupID*.23)-clock*3.),8.);
      float nodes=exp(-length(q)*18.)*pow(.5+.5*sin(clock*3.+id*31.),6.);
      float inkTrace=trail*(.17+.41*plate+.33*trim)+lead*(.18+.36*cellLight);
      bright+=inkTrace+edge*(.15+.95*runner)+nodes*.83;
      bright+=.08*sin(clock*2.+P.y+P.x*.42)*plate;
      ${p?`
      float delay=.052+.69*sat((P.y+.21*P.x+.28*P.z)/6.43)+id*.13;
      delay*=1.-edge*.42;
      visibility=smoothstep(max(0.,delay-.05),delay+.094,build);
      bright+=1.17*exp(-abs(delay-build)*29.);
      `:""}
      ${f?`
      float release=.096+.46*sat(radius*.26)+.32*id+.08*hash(vec2(groupID,seed));
      visibility=1.-smoothstep(release-.041,release+.02,fracture);
      bright+=.91*exp(-abs(release-fracture)*39.);
      `:""}
      if(visibility<.002)discard;
      `}

      ${t.style==="toon"?"bright=floor(bright*4.)*.31;":t.style==="natural"?"bright*=.77;":t.style==="stylized"?"bright=.26*floor(4.*bright)+.12;":""}
      float pane=pow(sat(1.-2.*hexd),3.);
      vec3 rgb=mix(a,b,sat(bright*1.36))+c*(.32*trim+max(0.,bright-.65)*1.03);
      rgb+=c*(sun*.41+.14*gleam+.12*pane)+mix(a,b,.56)*sky*.23;
      rgb*=1.-.52*damage*exp(-radius*1.7);
      float glass=${[3,4,5,9,10,12,16,17,26,34,35].includes(e)?".82":"1."};
      gl_FragColor=vec4(rgb,sat(bright*.73)*shine*visibility*(gl_FrontFacing?.93:.72)*glass);
      #include <colorspace_fragment>
    }`,4);m.name="Rigid contact surface";let A=[3,4,5,13,16,19,25,29,31,34,36].includes(e);if(a||Fr(T,G,A,p,f),o)return w.clock.value=0,w.hit.value=1.6,w.force.value=0,w.crack.value=t.damage,w.shine.value=1,()=>{};let S=(l||f)&&(t.force??1)>0,k,u,x;if(S){let U=new ct.InstancedBufferGeometry().copy(new ct.PlaneGeometry(2,2,a?24:72,1));if(U.instanceCount=a?3:7,U.setAttribute("instanceKey",new ct.InstancedBufferAttribute(Float32Array.from({length:U.instanceCount},(E,oe)=>oe),1)),u=T(U,Vr,Ir,5),u.name="Converging lance",!a){let E=new ct.InstancedBufferGeometry().copy(new ct.PlaneGeometry(1,1,44,18));E.instanceCount=4,E.setAttribute("layerIndex",new ct.InstancedBufferAttribute(new Float32Array([0,1,2,3]),1)),x=T(E,jr,Br,6),x.name="Helical lance head"}k=Pr(s,t,[{point:M.toArray(),n:v.toArray(),power:(t.force??1)*(f?1.32:.93),at:.36}],w)}let b=new ct.InstancedBufferGeometry().copy(new ct.PlaneGeometry(1,1)),F=es[e],z=Math.max(.15,t.density??1),O=Math.max(9,Math.floor((a?34:88)*z)),ie=S?Math.floor((a?46:149)*z*(t.spall??1)):0,ae=O+ie,N=new Float32Array(ae*4),W=U=>U-Math.floor(U);for(let U=0;U<ae;U++){let E=W(.377+U*.61803398875),oe=W(.186+U*.754877666),X=U%4,R=qs(e,U<O&&!n&&X===0?0:E,U<O&&X===1&&e!==16?1:oe,U%F);N.set([...R,U<O?-U-1:U+1],4*U)}return b.instanceCount=ae,b.setAttribute("anchor",new ct.InstancedBufferAttribute(N,4)),T(b,`attribute vec4 anchor;
    varying vec3 info;
    void main(){
      float sid=abs(anchor.w),ra=hash(vec2(sid,seed)),rb=hash(vec2(sid,seed+57.));
      vec3 p=anchor.xyz;
      float rad=length(p-site);
      float pin=step(anchor.w,0.);
      float alpha=.0,angle=.0;
      vec2 extent;
      if(pin>.5){
        float pulse=pow(.5+.5*cos(clock*3.+ra*6.283185+2.7*p.y),10.);
        alpha=(.11+.87*pulse)*smoothstep(.09+.69*sat(p.y/6.),.19+.69*sat(p.y/6.),build);
        alpha*=1.-smoothstep(.05,.46,fracture);
        extent=vec2(.125+.29*pulse)*(.49+.72*rb);
      }else{
        float detach=${f?`(.079+.029*rad+ra*.111)*${d.toFixed(5)}`:"ra*.21"};
        float age=hit-detach;
        float t=max(age,0.),theta=rb*6.283;
        vec3 direction=normalize(p-site+vec3(.001));
        vec3 vel=(vec3(sin(theta),cos(theta),ra*.5+.09)*(1.+3.*ra)+direction*.87)*force;
        ${f?"vel*=.63;vel.y+=.74;":"p=mix(site,p,.043);"}
        p+=vel*t*reach;
        p.xz+=.09*clamp(flow,vec2(-7.),vec2(7.))*t*t;
        p.y-=3.57*t*t;
        alpha=shine*(1.-smoothstep(.19,1.+rb,t))*step(0.,age)*smoothstep(0.,.11,p.y);
        angle=theta+t*5.;
        extent=vec2(.045+.112*ra,.17+.18*ra)*alpha*${f?"1.61":"1."};
      }
      info=vec3(alpha,pin,rb);tile=uv;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      mv.xy+=rot(angle)*(position.xy*extent)*length(modelViewMatrix[0].xyz);
      gl_Position=projectionMatrix*mv;
    }`,`varying vec3 info;
    void main(){
      if(info.x<.006)discard;
      vec2 p=tile*2.-1.;
      float d=length(p);
      vec3 color=mix(c*1.41,b,tile.y);
      float opacity=info.x;
      if(info.y>.5){
        float core=exp(-d*d*39.);
        float rays=exp(-min(abs(p.x),abs(p.y))*18.)*(1.-smoothstep(.07,.96,d));
        opacity*=core+.43*rays+.36*exp(-d*4.);
        color=c*(1.17+core)+b*.46;
      }else{
        float shape=max(abs(tile.x-.5)-tile.y*.52,tile.y-.93+.11*p.x);
        shape=max(shape,abs(p.x)*.51+tile.y*.36-.68);
        opacity*=1.-smoothstep(-.014,.02+min(.19,fwidth(shape)),shape);
        float edge=exp(-abs(shape)*52.);
        color=mix(a,b,.21+.52*smoothstep(-.018,.018,p.x)+.18*info.z)+c*(.23+edge);
        opacity*=.88;
      }
      gl_FragColor=vec4(color,opacity);
      #include <colorspace_fragment>
    }`,5),(U,E=0,oe=0)=>{let X=l||t.shieldMode==="powered"?U/d%1:Math.min(1,U/d),R=(Z,D)=>ct.MathUtils.smoothstep(X,Z,D);if((l||f)&&w.flow.value.set(E,oe),w.clock.value=X*2*Math.PI,w.cycle.value=X,w.hit.value=l||f?(X-.36)*d:1.6,S){let Z=w.hit.value;u.visible=Z>=-1.05&&Z<=.23,x&&(x.visible=Z>=-1.05&&Z<=.097),k(X*d,E,oe)}!l&&!f&&(w.force.value=0),w.crack.value=l||f?Math.max(f?.82:.13,t.damage??0)*R(.36,.52)*(l?1-R(.72,.98):1):t.damage??0,w.shine.value=f?1-R(.78,1):1,w.build.value=p?R(0,.24)*(1-R(.8,1)):1,w.fracture.value=f?R(.39,.77):0}}import*as Wt from"three";var{sin:Oe,cos:ft,min:Wr,max:Er,sqrt:a1,PI:fa,exp:vo,abs:o1}=Math,ia=2*fa,Vo=s=>Er(0,Wr(1,s)),As=s=>s*s*(3-2*s),s1=s=>{let t=Oe(s*79.691)*25739.774;return t-Math.floor(t)};function Or(s,t){let e=t/s.duration,a=Math.floor(s.variant/5),o=s.variant%5,{launch:l,hit:f,wave:p}=s.cine,c=(W,U)=>As(Vo((e-W)/(U-W))),d=c(0,.063)*(1-c(.843,.997)),n=c(.02,l+.04),h=c(p+.04,.972),w=a===2?Er(0,Wr(e,p)-f-.043):0,G=e-w,M=c(l,f),v=As(Vo((G-f)/.043))*(1-As(Vo((G-f-.043)/.097))),T=t-s.duration*w,m=(e-f-w)*s.duration,A=(e-p)*s.duration,S=e<f?0:vo(-m*5.7),k=e<p?0:vo(-A*4.8),u=o===3?-1:1,x=u*T*.43,b=a===2?c(p,p+.1):1,F=[.86,.48,-.72,1.25,0][o],z=(.1+.9*n)*(1-.93*h),O=.24+.76*n,ie=z*(1+.085*v),ae=[];function N(W,U,E,oe,X,R=0,Z=0){ae.push({x:W,y:2.7+U,z:E,rx:oe*ie,ry:X*ie,angle:R,yaw:Z})}switch(a){case 0:{let W=[1,3,2,4,1][o],U=(.018+.95*c(f-.022,f+.098))*(1-.38*h);for(let E=0;E<W;E++){let oe=F+(o===2?E*1.57:o===3?E*.76+x:0),X=o===1?(E-1)*1.23:0;N(-X*Oe(oe),X*ft(oe),-.25*E,o===4?4.8:o===2?3.13:3.34,(W===1?1.86:W===3?.67:.82)*U,oe,.13*Oe(T+E))}break}case 1:{if(o===1)for(let W of[-1,1])N(W*2*ft(x*3)*(1-M),W*1.54*Oe(x*3)*(1-M),-.18,1.37+.53*M,1.37+.53*M,W*.54+x*.19);else N(0,0,-.23,1.97,1.97,[-.29,.1,.35,.64,-.83][o]+.16*Oe(x),.22*Oe(x));break}case 2:{let W=[1,2,1,1,3][o];for(let U=0;U<W;U++){let E=U*ia/W+x,oe=W>1?1.7*(1-c(l,f)*.65):0;N(oe*ft(E),oe*.73*Oe(E),-.43*U,W>1?1.36:2.26,W>1?1.36:2.26,x*.28+U,ia*.047*Oe(x+U))}break}case 3:case 5:{let W=a===3?2:3+o,U=a===3?[0,fa/2,.14,.46,-.32][o]:fa/2;for(let E=0;E<W;E++){let oe=U+E*ia/W,X=a===3?1.39:1.04-.077*o,R=(1+.14*v+.12*h)*(.57+.43*n),Z=a===3&&o===1?.56:1;N(ft(oe)*3.35*R,Oe(oe)*1.93*R,Oe(2*oe)*.41+.25*ft(x+E),X*Z,X*(a===3&&o!==1?1.32:1),oe+x*.39,-.83*ft(oe))}break}case 4:{let W=[0,.18*ft(x*4),fa/2,-.12,.36][o];if(N(0,0,-.18,o===2?2.45:o===3?2.68:3.68,(1.2+.63*O)*(1-.49*v),W,.12*Oe(x*2)),o===3)for(let E=0;E<5;E++){let oe=ia*E/5+x;N(3.43*ft(oe),2.13*Oe(oe),.39*ft(2*oe),.82,.38,.35*Oe(oe),-.37*ft(oe))}break}case 6:{N(0,0,-.43,2.51,2.51,x*.64+.37*o,.28*Oe(x));break}case 7:{let W=o===2?2:o===4?3:1;for(let U=0;U<W;U++){let E=(U-.5*(W-1))*(1-(o===2?.94:.18)*M);N(2.94*E,o===4?o1(E)*1.18-.48:0,-.39*U,W>1?1.58:2.65,W>1?1.58:2.65,x*(U%2?.69:-.71),.37*ft(U+x))}break}}return{s,p:e,f:a,a:o,L:l,H:f,W:p,step:c,windGain:b,clock:T,age:m,wave:A,life:d,grow:n,charge:M,kick:v,hit:S,burst:k,turn:u,\u03B8:x,A:F,wide:z,close:h,gates:ae}}function Xr(s,t){let{s:e,p:a,f:o,a:l,L:f,H:p,W:c,step:d,clock:n,age:h,wave:w,life:G,grow:M,charge:v,kick:T,hit:m,burst:A,turn:S,\u03B8:k,A:u,wide:x,close:b,gates:F}=s;if(G<=0)return;let z=e.lod<2,O=z?13:7,ie=(N,W,U,E,oe,X,R,Z=0,D=ia,_=0,B=2.7)=>{let i=ft(E),r=Oe(E);t(oe,X,R,(C,g)=>{let Y=Z+D*C,j=N*ft(Y),P=W*Oe(Y);g[0]=j*i-P*r,g[1]=B+j*r+P*i,g[2]=_+U*Oe(Y)})},ae=d(p,p+.12)*(1-d(c+.04,.927));for(let N=0;N<(z?3:1);N++){let W=(.85+.22*N+1.14*v+.24*T)*x;ie(W,0,W,0,.048+.02*N,.35+.32*v,.32,n+N,ia*.86,0,.076+N*.014)}if(w>=0)for(let N=0;N<3;N++){let W=.21+a1(w+.002)*(5.42-.41*N);ie(W,0,W,0,.26-.075*N,vo(-w*2.7),.81-N*.31,0,ia,0,.084+.039*N)}if(h>=0){let N=.14+4.9*(1-vo(-h*2.46));ie(N,N,0,0,.25,vo(-3.23*h),.56,0,ia,.21),ie(N*.86,N*.5,N*.7,u,.077,vo(-h*2.64),.89)}if(o===0)for(let N=0;N<F.length;N++){let W=F[N],U=ft(W.angle),E=Oe(W.angle),oe=N%2===1?-1:1,X=.96*(Vo((a-f)/(p-f))**2-1+d(p,p+.064)*1.36);for(let R=-1;R<=1;R++)t(R===0?.37:.067,d(f-.035,f+.04)*(1-d(p+.014,p+.119)),R===1?.28:.9,(Z,D)=>{let _=oe*(X-.98*(1-Z))*4.1,B=.32*_*_*.083+R*.18*(1-Z);D[0]=W.x+U*_-E*B,D[1]=W.y+E*_+U*B,D[2]=.44+.51*ft(Z*fa)});for(let R=0;R<6;R++){let Z=R%2?-1:1,D=(R-2.5)*.043;t(R<2?.13:.058,(.93-.08*R)*ae,.16+R*.09,(_,B)=>{let i=(_-.5)*2,r=Oe(_*fa),C=W.rx*i,g=Z*W.ry*r*(1.07+D+.1*Oe(_*15+n*3+R))+.038*Oe(_*61+n+R*33);B[0]=W.x+U*C-E*g,B[1]=W.y+E*C+U*g,B[2]=.15*Oe(n+R+i*5)+.07})}}else if(o===1){let N=F[0].angle,W=ft(N),U=Oe(N);for(let E=0;E<O+5;E++){let oe=E*2.39996+n*(1+E%3)*.65,X=s1(E+3),R=x*(2.1+X*1.83),Z=l===3&&E%2?-.76:.33;t(.083+X*X*.36,.8-.25*X,X*.57,(D,_)=>{let B=oe+D*5.1,i=ft(B)*R,r=Oe(B)*R*Z+.093*ft(B*3+E);_[0]=i*W-r*U,_[1]=2.7+i*U+r*W,_[2]=Oe(B)*R-.65})}for(let E=0;E<(l===2?14:7);E++){let oe=E%2?-1:1;t(.17,(l===2?.72:.46)*ae,.51+E%3*.19,(X,R)=>{let Z=n*3+12*X+E,D=Oe(Z)*(.11+X*.44),_=X*oe*3.1;R[0]=W*D-U*_,R[1]=2.7+U*D+W*_,R[2]=.12+ft(Z)*.34})}}else if(o===2){for(let N of F)for(let W=0;W<3;W++){let U=(W+1)*S,E=h<0?v:1,oe=fa*.5+n*.16*S+U*(1-E)*ia*.75+(w>0?w*U:0);t(W===0?.17:.104,1,.62,(X,R)=>{R[0]=N.x+ft(oe)*N.rx*(X-.075)*(1-.19*W),R[1]=N.y+Oe(oe)*N.ry*(X-.075)*(1-.19*W),R[2]=N.z+.31})}if(l===2){let N=Oe(3*h)*.73;for(let W=0;W<5;W++)t(.088,.88,.72,(U,E)=>{E[0]=3.7*U*Oe(N)+.068*(W-2)*U,E[1]=4.77-3.7*U*ft(N),E[2]=.48+U*.09})}for(let N=0;N<4;N++)ie(x*(2.67+.1*N),1.96*x,1.72,.54*N,.055,.69,.34,n*.78+N,fa*1.43)}else if(o===3||o===5){let N=o===5?4:9;for(let W=0;W<F.length;W++){let U=F[W],E=Math.atan2(U.y-2.7,U.x);for(let oe=0;oe<N;oe++){let X=oe===0?1:1-.067*(oe%4),R=Vo(v*X+.41*d(p,p+.09)),Z=d(f-.047,f+.024)*(1-d(p+.038,p+.246)),D=1-.92*d(p+.069,p+.248);t(oe===0?.44:.114,Z*(1-.054*oe),oe===0?.88:.2+oe*.033,(_,B)=>{let i=R*(1-D+D*_),r=Oe(i*fa),C=(o===3?[8,1,1,16,3]:[1,2,1,6,13])[l],g=(oe===0?0:ft(oe*3.44+i*C+n*3)*(.37+.05*l))+(o===3&&l===2?1.53:W%2?.24:-.24);B[0]=U.x*(1-i)-Oe(E)*g*r,B[1]=2.7+(U.y-2.7)*(1-i)+ft(E)*g*r,B[2]=U.z*(1-i)+r*(.42+.47*Oe(oe*3.44+i*C+n*3))})}for(let oe=0;oe<(z?2:1);oe++){let X=1.09+.071*oe,R=ft(U.angle),Z=Oe(U.angle);t(.061,.82,.62,(D,_)=>{let B=D*fa*1.74+n*(oe?-.61:.67)+W+oe*3,i=ft(B)*X*U.rx,r=Oe(B)*X*U.ry;_[0]=U.x+ft(U.yaw)*(i*R-r*Z),_[1]=U.y+i*Z+r*R,_[2]=U.z-Oe(U.yaw)*(i*R-r*Z)+.012})}}}else if(o===4){let N=F[0];for(let W=0;W<O+1;W++){let U=W%2?-1:1,E=W/(O+1);t(.07+.14*E,.85-.52*E,.07+.61*E,(oe,X)=>{let R=N.rx*(2*oe-1)*1.13,Z=(1.03+E*.51)*Oe(fa*oe)*N.ry*U+.12*Oe(9*oe+n*4+W);X[0]=R*ft(N.angle)-Z*Oe(N.angle),X[1]=2.7+R*Oe(N.angle)+Z*ft(N.angle),X[2]=.3*ft(6*oe+W+n)})}for(let W=0;W<9;W++){let U=ia*W/9;t(.107,.72*d(f,f+.08)*(1-d(p,p+.08)),.33,(E,oe)=>{let X=v*(.48+.52*E),R=4.23*(1-X),Z=U+X*(l===4?3.1:1.23);oe[0]=ft(Z)*R,oe[1]=2.7+.66*R*Oe(Z),oe[2]=.74+R*.4})}}else if(o===6){let N=[6,3,4,9,7][l];for(let W=0;W<(l===2?3:2);W++){let U=k*(W%2?-1:1),E=x*(2.96-.19*W)+.33*(1-v);for(let oe=0;oe<N;oe++){let X=oe*2/N*fa+U;t(.116,.91,.41+.23*W,(R,Z)=>{let D=E*((1-R)*Oe(X)+R*Oe(X+ia/N)),_=E*((1-R)*ft(X)+R*ft(X+ia/N));Z[0]=_,Z[1]=2.7+D*ft(W*1.17),Z[2]=.21+D*Oe(W*1.17)})}}}else{let N=6+l*2;for(let W=0;W<N;W++){let U=ia*W/N+k*.84,E=.49+.51*(W%2);for(let oe=0;oe<(z?3:2);oe++)t(oe===2?.27:.083,.76,.14+.24*oe,(X,R)=>{let Z=U+Oe(X*ia)*(.35+oe*.067)+.46*ft(X*fa+n*.85),D=(.7+Oe(X*fa)*(2.18+.63*E+.72*ae))*x;R[0]=ft(Z)*D,R[1]=2.7+.74*Oe(Z)*D,R[2]=.25+Oe(X*ia+W+n)*1.16})}}}import*as Fa from"three";function Hr(s){let t=new Fa.InstancedBufferGeometry().copy(new Fa.PlaneGeometry(2,2)),e=new Fa.InstancedBufferAttribute(new Float32Array(28),4).setUsage(Fa.DynamicDrawUsage),a=new Fa.InstancedBufferAttribute(new Float32Array(28),4).setUsage(Fa.DynamicDrawUsage);return t.setAttribute("pose",e),t.setAttribute("shape",a),s("Event horizons",t,`
    attribute vec4 pose,shape;
    varying vec2 q;
    varying vec3 ray;
    varying float serial;
    void main(){
      serial=shape.w;
      q=position.xy*1.35;
      float c=cos(pose.w),s=sin(pose.w);
      float y=shape.z;
      vec3 U=vec3(c*cos(y),s,-c*sin(y));
      vec3 V=vec3(-s*cos(y),c,s*sin(y));
      vec3 N=cross(U,V);
      vec3 world=pose.xyz+q.x*shape.x*U+q.y*shape.y*V;
      vec3 eye=(vec4(cameraPosition,1.)-modelMatrix*vec4(world,1.)).xyz;
      ray=eye*mat3(modelMatrix)*mat3(U,V,N);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
    }`,`
    varying vec2 q;
    varying vec3 ray;
    varying float serial;

    float silk(vec2 p){
      vec2 u=rot(.86)*p;
      float n=.52*cloud(p)+.25*cloud(2.07*u);
      n+=.14*cloud(4.86*p);
      if(level<2.)n+=.074*cloud(9.86*u)+.04*cloud(19.8*p);
      return n;
    }
    float stars(vec2 p,float cut){
      vec2 cell=floor(p);
      vec2 d=fract(p)-.5-.54*(vec2(hash(cell),hash(cell+31.7))-.5);
      float pick=hash(cell+77.);
      float intensity=.51+.49*sin(clock*1.33+pick*2178.);
      float flake=exp(-dot(d,d)*(176.+168.*pick));
      return flake*step(cut,pick)*(.68+intensity);
    }
    vec3 cosmos(vec2 p,vec2 parallax){
      vec2 n=rot(.32*programID+serial)*p;
      vec2 field=n-parallax*.24+vec2(seed*9.3,.04*clock);
      float a=silk(3.12*field);
      float b=silk(6.7*field+vec2(.13*clock+a,a*2.7));
      float rip=exp(-4.2*abs(n.y+.19*sin(4.3*n.x+clock*.28)+.87*(b-.48)));
      vec3 gas=mix(abyss,plasma*(.29+1.12*pow(a,3.)),b*b);
      vec3 sky=abyss*.126+gas*(.11+1.08*rip);
      sky+=sun*.27*rip*smoothstep(.43,.88,a*b+.28*a);
      float glints=stars(19.*(p-.35*parallax)+serial,.82);
      if(level<2.)glints+=.52*stars(41.*(p-.6*parallax),.64);
      return sky+glints*(sun*.89+vec3(.62));
    }
    vec3 world(vec2 p,vec3 sky){
      // Spherical terminator, thin atmosphere and auroral belts.
      float r=length(p);
      vec3 normal=normalize(vec3(p,sqrt(max(.0,1.-dot(p,p))))+vec3(.0001));
      vec3 l=normalize(vec3(-.84,.64,-.42));
      float shine=dot(normal,l);
      vec2 attr=vec2(atan(normal.z,normal.x+.00001)*.78,asin(clamp(normal.y,-.999,.999)));
      float continents=silk(attr*4.74+vec2(clock*.14,0.));
      float curl=.43+.57*cloud(vec2(7.7*attr.x-clock*.17,59.*attr.y+18.*continents));
      vec3 surface=mix(abyss*.19,sun*.68+plasma*.83,continents*curl);
      surface*=.07+max(0.,shine);
      float halo=exp(-17.*abs(1.-r))*(.065+.87*max(.0,shine));
      return mix(surface,sky,smoothstep(.994,1.,r))+(sun+plasma)*halo*1.29;
    }
    void main(){
      vec2 par=normalize(ray+vec3(.0001)).xy;
      vec2 p=q;
      float r=length(p)+.0001,phi=atan(p.y,p.x+.00001);
      float noise=cloud(12.*p+.37*clock)-.5;
      float spread=.013+.027*hit;
      float d=r-.969;
      float gear=0.,jitter=0.,cut=0.;
      float polygon=edition==.0?6.:edition==1.?3.:edition==2.?4.:edition==3.?9.:7.;
      if(family==0.){
        float seam=.062*noise+.039*sin(9.*p.x-clock*1.3);
        d=abs(p.y-seam)-.9*max(.0,1.-p.x*p.x)+max(.0,abs(p.x)-1.);
        d=max(d,abs(p.x)-1.);
      }
      if(family==1.)d=r-.944;
      if(family==2.)d=r-.96;
      if(family==3.||family==5.)d+=.061*noise+.028*sin(phase*26.+7.*phi);
      if(family==4.)d=max(abs(p.y)-.91*max(.0,1.-p.x*p.x),abs(p.x)-1.)+.017*noise;
      if(family==6.){
        float sector=TAU/polygon,arc=mod(phi+.5*sector,sector)-.5*sector;
        d=r*cos(arc)-.85;
        vec2 uv=vec2(phi*(17.+edition)/TAU+.041*sin(r*21.+phi*7.)+.09*noise,r);
        float faults=abs(fract(uv.x)-.5)*r;
        cut=line(faults,.008)*smoothstep(.035,.2,charge+.082*age-r*.4);
        cut+=.46*line(faults-.046,.007)*smoothstep(.47,1.,r);
        jitter=floor(uv.x)*.47;
      }
      if(family==7.)d+=.23*sin(phi*(6.+2.*edition)-3.*r)+.071*noise;
      if(d>.22)discard;
      vec2 coord=p-(.1+spread)*par;
      if(family==1.){
        float lens=.25/(r+.04);
        coord=rot(.4*clock-lens)*coord*(1.+lens);
      }
      if(family==6.)coord=rot(jitter)*coord+vec2(.063*cos(jitter),.12*sin(jitter+age));
      float strength=1.-smoothstep(.0,.21,d);
      vec3 sky=cosmos(coord,par);
      float halo=line(d,.074),thread=line(d,.008);
      if(family==0.){
        vec2 uv=rot(.32*edition)*coord;
        uv.y*=1.-.41*smoothstep(.0,1.,abs(coord.x));
        uv.x*=2.02;
        sky=world((uv-vec2(-.14,-.27))/.53,sky);
      }
      if(family==1.){
        float ring=abs(r-.636+.018*sin(phi+.9*clock));
        float burn=.64+.29*noise+.085*sin(217.*r-.82*clock+8.*phi);
        float acc=line(ring,.037)*(.67+.24*cos(phi)+.29*sin(5.*phi-clock));
        sky*=smoothstep(.624,.677,r);
        vec2 dst=p;
        dst.y+=-.1-abs(sin(phi))*.16;
        float fabric=length(vec2(dst.x,3.9*dst.y));
        float belt=(.55+.45*sin(92.*fabric+11.*phi-4.*clock))*(1.-smoothstep(.64,1.52,fabric));
        belt*=smoothstep(.71,.95,fabric);
        sky+=(plasma*.85+sun*.16)*burn*(line(ring,.24)*.37+belt*1.75+1.2*acc);
        sky+=sun*(line(ring,.012)+.23*belt);
        sky*=smoothstep(.57,.631,r);
        thread*=.23;halo*=.19;
      }
      if(family==2.){
        float u=phi/TAU;
        float teeth=abs(fract(u*60.+.05*clock)-.5);
        float pend=abs(fract(u*12.+.01*clock)-.5);
        gear=.56*line(r-.75,.006)+.56*line(r-.927,.006);
        gear+=line(teeth,.032)*smoothstep(.82,.87,r)*step(r,.927);
        gear+=.93*line(pend,.029)*smoothstep(.71,.76,r)*step(r,.935);
        gear+=.48*line(r-.31-.025*sin(23.*phi+3.*clock),.011);
        gear+=.82*line(r-.065,.019);
        float petals=abs(cos(6.*phi+clock*.32));
        gear+=.6*line(r-.39-.26*petals,.009);
        sky*=.47;
      }
      if(family==3.||family==5.||family==7.){
        float a=3.*phi-16.*r+2.7*clock;
        float spiral=pow(.5+.5*cos(a+5.*noise),5.)*.26;
        sky+=(plasma+sun*.075)*(spiral+.47*line(.23*r,.086));
        sky+=sun*.7*line(r,.128)*(.23+.91*charge);
      }
      if(family==4.){
        vec2 uv=coord*vec2(1.83,1.);
        float radius=length(uv),spiral=atan(uv.y,uv.x+.0001);
        float fiber=.36+.64*cloud(vec2(spiral*31.,4.*radius-clock*.37));
        float iris=1.-smoothstep(.74,.82,radius);
        float pupil=length(uv*vec2(2.12+.86*hit,.87));
        vec3 inner=(plasma*1.12+sun*.17)*fiber*(.24+.56*line(radius-.43,.23));
        sky=mix(sky*.16,inner+sky*.46,iris);
        sky+=sun*.43*line(radius-.782,.013);
        sky*=smoothstep(.42,.45,pupil);
        sky+=sun*(.52*line(pupil-.44,.025)+.72*line(length(uv-vec2(-.23,.26)),.07));
      }
      if(family==6.)sky+=cut*(sun*.65+plasma*.46)+.063*sun*cos(jitter);
      float tint=.52+.44*sin(4.*phi-2.*clock);
      vec3 light=mix(plasma,sun,tint*.42);
      float heat=1.03+.48*noise+.15*sin(23.*phi+5.*noise-clock);
      vec3 col=max(vec3(.0),sky)+light*(halo*.49*heat+gear*1.19)+thread*(sun+.5*plasma)*1.63;
      col+=(.5*hit+.23*burst)*sky;
      float alpha=life*strength;
      if(alpha<.03)discard;
      gl_FragColor=vec4(grade(col),alpha);
      FINAL
    }`,3,!0),({gates:o})=>{t.instanceCount=o.length;for(let l=0;l<o.length;l++){let f=o[l];e.setXYZW(l,f.x,f.y,f.z,f.angle),a.setXYZW(l,f.rx,f.ry,f.yaw,l)}e.needsUpdate=a.needsUpdate=!0}}import*as go from"three";function Rr(s,t){let e=new go.InstancedBufferGeometry().copy(new go.PlaneGeometry(1,1)),a=3+Math.max(70,Math.floor((t.density??1)*(t.lod<2?1350:750)));e.instanceCount=a,e.setAttribute("serial",new go.InstancedBufferAttribute(Float32Array.from({length:a},(o,l)=>l),1)),s("Time glass and embers",e,`
    attribute float serial;
    varying vec4 dust;
    varying vec2 pt;
    void main(){
      float j=serial;
      float a=hash(vec2(j,seed)),b=hash(vec2(j,seed+7.)),c=hash(vec2(j,seed+23.17)),d=hash(vec2(j,seed+19.11));
      vec3 p=vec3(0.,2.7,0.);
      float intensity=0.,angle=0.,kind=0.;
      vec2 extent=vec2(0.);
      float spin=a*TAU;
      if(j<3.){
        p.z=.53;
        float on=age<.0?0.:1.;
        float glint=charge*(1.-on);
        if(j<.5){
          intensity=sat(.38*glint+1.23*hit+.59*burst);
          extent=vec2(1.+6.*hit+3.*burst+1.53*glint);
        }else if(j<1.5){
          intensity=.71*hit+.23*burst;
          extent=vec2(13.,.6);
          angle=family==0.?.86-.13*edition:.0;
        }else{
          intensity=.31*glint+.57*hit;
          extent=vec2(7.5,.18);
          angle=1.45;
        }
      }else if(c<.42){
        // The dust velocities are functions of the master clock, including
        // the time-stop plateau. The orbit tightens during the intake.
        float q=fract(clock*.36+b);
        float radius=(1.-q)*3.02+.47+2.42*(1.-charge);
        if(age>=.0)radius+=sat(age)*2.1;
        float theta=spin+2.07*clock+5.*q;
        p+=vec3(cos(theta),.74*sin(theta),.72*cos(theta*1.3+b*8.))*radius;
        p.xz+=breeze*.044*q;
        angle=theta+1.57;
        intensity=(.39+b*.62)*sin(q*3.14159)*grow;
        extent=vec2(.034+.16*d*d,.015+b*.048);
        kind=1.;
      }else{
        float k=max(0.,age-(family==2.?.019:.14)*d);
        float speed=(1.2+5.7*b)*(family==2.?4.4:1.);
        float sweep=family==0.?mix(spin,.89+floor(a*2.)*3.14159+.44*(c-.6),.33):spin;
        float dr=(1.-exp(-k*2.7))*speed;
        if(family==6.)dr+=1.46*d;
        p+=vec3(cos(sweep),sin(sweep)*.73,(d-.36)*1.5)*dr;
        p.z+=.39;
        p.xz+=.129*breeze*k*k;
        p.y-=k*k*(family==2.?6.3:2.67);
        angle=sweep;
        intensity=step(.0,age-.016*b)*(1.-smoothstep(.2+b*.4,1.3+b*.75,k))*smoothstep(.0,.17,p.y);
        if(c>.894||family==6.&&c>.73){
          kind=2.;
          angle+=k*(a-.5)*13.;
          float w=family==6.?.45:.24;
          extent=vec2(.11+w*d*d,.07+w*b*b)*intensity;
        }else{
          kind=1.;
          extent=vec2(.09+.65*b*exp(-k*2.),.024+.066*d)*intensity;
        }
      }
      vec4 mv=modelViewMatrix*vec4(p,1.);
      mv.xy+=rot(-angle)*(position.xy*extent)*length(modelViewMatrix[0].xyz);
      dust=vec4(intensity,kind,b,c);
      pt=2.*uv-1.;
      gl_Position=projectionMatrix*mv;
    }`,`
    varying vec4 dust;
    varying vec2 pt;
    void main(){
      if(dust.x<.005)discard;
      vec3 col=mix(plasma,sun,dust.z*.72);
      float alpha=dust.x*life;
      if(dust.y<.5){
        float r=length(pt);
        float core=line(r,.083)*2.1;
        float ray=line(min(abs(pt.x),abs(pt.y)),.017)*(1.-smoothstep(.07,.89,r));
        col=mix(plasma,sun,sat(core+ray));
        alpha*=core+ray+.58*line(r,.34)*(1.-smoothstep(.56,.96,r));
        col*=2.;
      }else if(dust.y<1.5){
        float r=length(pt);
        alpha*=line(r,.48)*(1.-smoothstep(.69,1.,r));
        col+=sun*line(r,.28)*1.24;
      }else{
        // Broken panes have unequal facets with a polished edge.
        float edge=max(abs(pt.y+.15*pt.x)-.53*(pt.x+1.),pt.x-.69+.34*pt.y);
        edge=max(edge,abs(pt.y)-.64+.1*pt.x);
        edge=max(edge,pt.x-.63-.5*pt.y);
        if(edge>.0)discard;
        float light=step(pt.y,.19*pt.x-.12)+.32*step(.07+pt.y*1.21,pt.x);
        col=mix(abyss,col,.11+.39*light+.21*dust.w)+sun*.78*line(edge,.089);
        alpha*=.36+.32*light;
      }
      gl_FragColor=vec4(grade(col),sat(alpha));
      FINAL
    }`,5)}var Df=`Firmament cleaver|An oblique cut splits the sky over a frozen moon.|301769 8f4aff 8cfff9|5.6 25 48 59
Orion's belt|Parallel tears send three cuts through one point.|081c61 008dff fff3ac|5.1 26 52 59
World crossing|Crossed tears open and eject a spark.|54062e ff285e ffeecd|4.7 24 43 53
Storm spectrum|Slender fissures revolve around a shared blade.|1b0c56 ad3eff ffacf1|6.2 32 54 68
Equatorial scar|A long horizontal fault disgorges a heat front.|5d1209 ff5914 fff6b0|4.9 21 41 52
Accretion crown|A plasma belt spirals beyond the event horizon.|4e1405 ff6806 fff4ad|7.5 31 56 70
Gravity tides|Twin shadows collide on decaying orbits.|091246 4a55ff d9f5ff|6.8 23 55 65
Last pulsar|Polar jets erupt from a dying star.|052c5e 09c5f3 ffe3d2|7.1 29 59 71
Orbit jump|Bright currents recoil as tilted disks collide.|510c3a f75791 96ffe4|5.5 28 51 64
Light limit|A falling cloud curls around a black disk.|172255 9a7cef ffd7a6|7.8 36 61 74
Thirteenth hour|The hands meet in a blast and its sparks freeze in place.|51300e f6a542 c3faff|7.4 28 46 72
Second minute|Offset clock faces suspend flying shards.|16375b 40bbf5 ffe3a0|6.5 22 48 66
Contact second|A pendulum cuts the dial just before time stops.|28214c eac1af d1fcff|6.9 27 44 68
Retrograde|Hands running backwards arrest a ring of sparks.|45062c e73957 ffc973|5.9 32 51 73
Eclipse of hours|Three spinning dials collide and freeze moving glass.|100e5a 9b67fa ffc380|8.1 33 53 76
Tunnel threads|Two gates braid threads of light into a knot.|102863 377eff f7a7ff|6.2 32 55 66
Gates of zenith|A vertical discharge connects opposing mouths of a tunnel.|143045 22e1d4 fffcbc|5.4 29 53 64
Twin arc|Pairs of charges race in arcs over an abyss.|672104 fa9f19 ffc7d6|5.9 24 50 62
Serpent route|A ring rises where two twisting paths meet.|092a1f 09de8a fdffb6|6.3 33 58 67
Bridge collapse|The tunnels drift apart after their currents collide.|341357 c534f3 79f9ff|6.6 27 52 64
Abyssal gaze|An eye opens in a star cloud. Its pupil contracts on impact.|591228 f52246 ffc571|6.7 31 57 67
Seer's dream|A golden gaze tilts under the pressure of spirals.|70270b f1a819 fff9d5|7.3 36 61 71
Meridian eye|A vertical cleft focuses rays from both sides.|140946 b03ef6 8dfbf2|5.5 22 45 58
Great watcher|Lesser pupils orbit a central eye.|092336 2ccda1 fbe68a|7.5 24 59 70
Medusa's gaze|Winding beams converge on an ice-blue iris.|102c66 278cff b9f6ff|5.3 34 52 61
Star battery|Three portals fire a salvo into the heart of the formation.|2d064f dc37ff ffe194|5.3 27 51 61
Cross of fire|Four portal cannons close a fiery pincer.|5e1913 fc670f fffdb3|5.6 29 49 58
Needle constellation|Five blue needles pour into a common well.|181556 116dff 98ffda|6.1 30 55 65
Six poles|Six eddies eject projectiles along bent paths.|3e0a37 e84583 b8fff6|6.7 32 57 69
Siege wreath|Seven foci merge inside a single ring.|4e2305 eaa21d fff1da|7.2 33 59 70
Shattered mirror|A monolith splits radially, revealing glints of distant galaxies.|082340 30d2ef ffc7ac|5.6 24 47 61
Midnight triangle|Three sharp edges cross the void and shatter its surface.|1a1954 755aef 7effef|6.8 34 58 69
Astral prison|A cage enclosing a luminous core breaks into glass scales.|0e3827 20d190 fff7b5|5.7 23 50 64
Crown fault|The spires of a crystalline crown turn inward one by one.|552505 f0a03e fff2bb|6.3 31 54 65
Glass rose|A layered mirror flexes and scatters sharp petals.|59082a ff3d6c fcbbff|6.5 27 51 63
Nebula blossom|Streams of light grow around a blossoming rift.|22104e 9948ff ffa070|7.3 35 58 68
Tidal lily|Cold petals curl into a narrow strait of blue light.|063665 00d5fc ffb5f5|6.9 30 56 69
Union of suns|Twin star rosettes fuse in a single flash.|742b0e f97417 fff38b|7.1 36 60 72
Void fern|Emerald shoots curl between collapsing petals.|0c3150 11da83 eeffb2|6.2 31 52 64
Falling star garden|Open blossoms cast streamers beyond the garden.|480652 ff49bc 99fcff|8 36 61 74`.trim().split(`
`);var Yr=`
  uniform vec3 abyss,plasma,sun;
  uniform vec2 breeze;
  uniform float clock,phase,age,wave,charge,grow,hit,burst,life,level,seed,edition,programID,family,styleId,chaos;
  const float TAU=6.28318530718;
  float sat(float x){return clamp(x,0.,1.);}
  float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float cloud(vec2 p){
    vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
  float line(float d,float w){return exp(-abs(d)/w);}
  vec3 grade(vec3 col){
    if(styleId==1.)return mix(col,vec3(dot(col,vec3(.25,.65,.1))),.25)*.87;
    if(styleId==2.)return floor(col*11.+.35)/10.;
    if(styleId==3.)return floor(col*4.+.39)/4.;
    return col;
  }
`;function i1(s,t){let e=[68,51,37,24][t.lod]||48,a=61*(e+1)*2,o=new Wt.BufferGeometry,l=[];function f(G,M){let v=new Wt.BufferAttribute(new Float32Array(a*M),M).setUsage(Wt.DynamicDrawUsage);return o.setAttribute(G,v),v}let p=f("position",3),c=f("slope",3),d=f("strip",4);for(let G=0;G<61;G++)for(let M=0;M<e;M++){let v=2*(G*(e+1)+M);l.push(v,v+1,v+3,v+3,v+2,v)}o.setIndex(l),s("Caustics and cutting edges",o,`
    attribute vec3 slope;
    attribute vec4 strip;
    varying vec4 detail;
    varying float side;
    void main(){
      vec4 mv=modelViewMatrix*vec4(position,1.);
      vec3 tangent=mat3(modelViewMatrix)*slope;
      vec2 n=normalize(vec2(-tangent.y,tangent.x)+vec2(.000001));
      float taper=.17+.83*sqrt(max(.0,sin(abs(strip.x)*3.14159)));
      side=sign(strip.x);
      mv.xy+=n*strip.y*.5*side*taper*length(modelViewMatrix[0].xyz);
      detail=vec4(abs(strip.x),strip.z,strip.w,taper);
      gl_Position=projectionMatrix*mv;
    }`,`
    varying vec4 detail;
    varying float side;
    void main(){
      float f=detail.x;
      float tear=cloud(vec2(13.*f-2.7*clock,side*3.+clock));
      float edge=side+.19*(tear-.5)*chaos;
      float core=line(edge,.16),aura=line(edge,.52);
      float cap=.69+.31*sin(f*23.54+tear-clock*4.);
      vec3 col=mix(plasma,sun,detail.z*.61)*(.38+cap)+sun*core*1.76;
      float opacity=(1.03*core+.74*aura)*detail.y*life*detail.w*(.7+tear*.54);
      opacity*=1.-smoothstep(.72,.99,abs(side));
      gl_FragColor=vec4(grade(col),sat(opacity));
      FINAL
    }`,4);let n=[0,0,0],h=0;function w(G,M,v,T){if(M<.003||h>=61)return;let m=2*h*(e+1);for(let S=0;S<=e;S++){let k=m+S*2,u=S/e;T(u,n),p.setXYZ(k,n[0],n[1],n[2]),p.setXYZ(k+1,n[0],n[1],n[2]),d.setXYZW(k,u+1e-5,G,M,v),d.setXYZW(k+1,-u-1e-5,G,M,v)}let A=p.array;for(let S=0;S<=e;S++){let k=m+S*2,u=(S?k-2:k)*3,x=(S<e?k+2:k)*3,b=A[x]-A[u],F=A[x+1]-A[u+1],z=A[x+2]-A[u+2];c.setXYZ(k,b,F,z),c.setXYZ(k+1,b,F,z)}h++}return G=>{if(h=0,Xr(G,w),o.setDrawRange(0,h*e*6),!!h)for(let M of[p,d,c])M.clearUpdateRanges(),M.addUpdateRange(0,h*(e+1)*2*M.itemSize),M.needsUpdate=!0}}function Zr(s,t){let e=h=>({value:h}),a=Math.min(3,Math.max(0,t.lod|0)),[o,l,f]=t.colors.map(h=>new Wt.Color(h)),p={abyss:e(o),plasma:e(l),sun:e(f),breeze:e(new Wt.Vector2),clock:e(0),phase:e(0),age:e(0),wave:e(0),charge:e(0),grow:e(0),hit:e(0),burst:e(0),life:e(0),level:e(a),seed:e((t.seed??t.id)%703*.431),edition:e(t.variant%5),programID:e(t.variant),family:e(Math.floor(t.variant/5)),styleId:e({natural:1,stylized:2,toon:3}[t.style]||0),chaos:e(t.turbulence??1)};function c(h,w,G,M,v,T=!1){let m=new Wt.ShaderMaterial({uniforms:p,side:Wt.DoubleSide,transparent:!0,forceSinglePass:!0,depthWrite:T,blending:T?Wt.NormalBlending:Wt.AdditiveBlending,vertexShader:Yr+G,fragmentShader:Yr+M.replace("FINAL",`
#include <colorspace_fragment>
`)}),A=new Wt.Mesh(w,m);return A.name="Fracture / "+h,A.renderOrder=v,A.frustumCulled=!1,s.add(A),A}let d=Hr(c),n=i1(c,t);return Rr(c,t),(h,w=0,G=0)=>{let M=Or(t,h);p.breeze.value.set(w*M.windGain,G*M.windGain),p.phase.value=M.p;for(let v of["clock","age","wave","charge","grow","hit","burst","life"])p[v].value=M[v];d(M),n(M)}}import*as wt from"three";var Ss=`
  uniform float t,age,period,k,seed,volt,chaos,stroke,endFade,charge;
  uniform vec3 deep,mid,tip;
  uniform vec2 breeze;
  const float TAU=6.28318530718;
  float sat(float x){return clamp(x,0.,1.);}
  float peak(float x,float gain){return exp(-gain*abs(x));}
  float hash(float n){
    vec3 p=fract((n+.071*seed)*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  vec3 hash3(float n){
    vec3 p=fract((n+.041*seed)*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);
    return fract((p.xxy+p.yxx)*p.zyx)*2.-1.;
  }
  vec3 spin(float a,float r,float y){return vec3(cos(a)*r,y,sin(a)*r);}
  float rise(float a,float b,float x){return smoothstep(a,max(a+.0001,b),x);}
`,Kr=`
  void emit(vec3 rgb,float opacity){
    gl_FragColor=vec4(rgb,sat(opacity*endFade));
    #include <colorspace_fragment>
  }
`,Jr=`
  attribute vec4 first,last,target,branch;
  varying vec4 beam;
  varying vec3 profile;
  vec3 jitter(float u,float cells,float key){
    float x=u*cells,i=floor(x),f=fract(x);
    return mix(hash3(i+key),hash3(i+1.+key),mix(f,smoothstep(.0,1.,f),.31));
  }
  vec3 turbulence(float u,float key){
    float clock=age*ceil(8.7*period),c=floor(clock);
    float j=mod(c+1.,ceil(8.7*period));
    // The main leader wanders slowly, the fine corona changes faster.
    vec3 slow=jitter(u,5.,key+31.)*.82;
    vec3 a=jitter(u,13.,key+c*73.),b=jitter(u,13.,key+j*73.);
    vec3 high=mix(jitter(u,41.,key+c*47.+381.),jitter(u,41.,key+j*47.+381.),smoothstep(.42,.99,fract(clock)));
    return slow+.54*mix(a,b,smoothstep(.33,1.,fract(clock)))+.23*high;
  }
  vec3 line(float u,float key){
    float m=target.z,idx=target.w,offset=TAU*idx/branch.x;
    float angle=offset+age*TAU;
    float bell=4.*u*(1.-u);
    vec3 p=mix(first.xyz,last.xyz,u);
    if(m==1.)p+=spin(angle*2.-offset+TAU*u*1.52,1.14*bell,0.);
    if(m==2.){
      float a=angle+u*TAU;
      float elevation=.86*sin(TAU*u+offset)+.44*sin(age*TAU*2.+idx);
      p+=spin(a,1.79*cos(elevation),1.79*sin(elevation));
      bell=1.;
    }
    if(m==3.){
      float r=.73+.58*sin(3.141593*u)+.36*cos(9.*u);
      p=spin(angle+u*2.83,r,.16+4.57*u);
      p.y+=.46*sin(2.*angle)*u;
    }
    if(m==4.)p=first.xyz+spin(TAU*u,2.38,0.);
    if(m==5.){
      float h=.24+4.88*age;
      p=vec3((2.*u-1.)*(.46+.33*h),h+.61*bell,0.);
    }
    if(m==6.){
      float expand=sat((age-.36)*1.78);
      float r=.17+4.28*(1.-exp(-expand*3.23));
      p=spin(TAU*u,r*(1.-idx*.122),.17+idx*.22+.28*sin(TAU*u*5.+age*15.)*(1.-expand));
    }
    if(m==7.)p=spin(angle*2.-offset-u*TAU*1.31,.27+2.42*pow(u,1.44),.17+u*5.12);
    if(m==8.)p+=bell*vec3(0.,cos(4.*TAU*u-t*6.+offset),sin(4.*TAU*u-t*6.+offset))*.34;
    if(m==9.)p=spin(TAU*u*9.+angle,.41,.19+u*3.04);
    vec3 drift=turbulence(u,key);
    float scale=k==6.||m==9.?.052:k==9.?.16:k==0.||k==2.?.47:.28;
    if(m==2.)drift=sin(TAU*u*9.+angle)*.18*hash3(key)+sin(TAU*u*5.-angle)*.35*hash3(key+18.);
    if(m==4.||m==6.)scale*=.42;
    p+=drift*scale*bell*chaos;
    p.xz+=breeze*bell*(m==9.?.001:.032)*(.49+.38*sin(key+age*TAU));
    if(k==13.)p.y=.132+abs(drift.y)*.13*bell;
    return p;
  }
  void main(){
    float key=branch.y,twig=branch.z,stage=branch.w;
    float cut=hash(twig+key*2.71),far=hash(key+twig*9.73);
    bool forked=twig>0.;
    float pulse=sat((age-first.w)/max(.0001,last.w-first.w));
    if(last.w<.001||target.z==6.)pulse=1.;
    float after=(age-last.w)*period;
    float alpha=target.x>=1.?1.:1.-smoothstep(mix(last.w,target.x,.34),target.x,age);
    alpha*=step(first.w,age);
    if(k==16.)alpha*=smoothstep(.0,.09,age)*(1.-smoothstep(.82,.99,age));
    if(alpha<.001){gl_Position=vec4(0.,0.,-2.,1.);return;}
    float u=uv.x,base=.08+.82*cut;
    float lead=pow(pulse,.81);
    float j=forked?sat((lead-base)*7.):lead;
    float f=u*j;
    vec3 p;
    if(!forked){
      p=line(f,key);
    }else{
      vec3 anchor=line(base,key);
      vec3 flow=normalize(line(base+.021,key)-anchor+vec3(.00001));
      vec3 offset=normalize(hash3(key+twig*32.1)+vec3(.00001));
      vec3 dir=normalize(flow*.71+offset*.87+vec3(.00001));
      float size=(.32+far*1.42)*(k==9.?.32:k==13.?1.21:1.);
      if(stage>.5){
        float mark=.21+.52*hash(twig+34.);
        anchor+=dir*(size*mark)+jitter(mark,8.,key+twig)*.22*chaos*4.*mark*(1.-mark);
        dir=normalize(dir*.73+hash3(twig+33.)*.72+vec3(.00001));
        size*=.48;
      }
      p=anchor+dir*(f*size)+jitter(f,8.,key+twig+stage*19.)*.22*chaos*4.*f*(1.-f);
      p.xz+=breeze*f*f*.022;
      if(k==13.)p.y=.13+abs(p.y-anchor.y)*.091;
      alpha*=smoothstep(.0,.25,j)*(.48+.52*pow(.5+.5*cos(age*TAU*7.+key+twig*6.),2.));
    }
    float rf=k==13.?.65:1.;
    float amp=target.x>=1.?1.:1.+.84*step(0.,after)*exp(-max(.0,after)*6.);
    float voltage=volt*amp*(.79+.21*sin(age*TAU*9.+key));
    if(k==9.)voltage*=.81;
    if(k==10.)voltage*=.71;
    if(k==0.||k==2.||k==18.)voltage*=.86;
    float radius=stroke*(.19+.129*voltage)*target.y*rf;
    if(forked)radius*=mix(.48,.272,stage)*(.28+.72*(1.-u));
    vec4 eye=modelViewMatrix*vec4(p,1.);
    // The projected tangent controls the ribbon normal. A centred finite
    // difference keeps the core joined even across a sharp fork.
    vec3 tangent=forked?p-line(base,key):line(min(1.,f+.012),key)-line(max(.0,f-.012),key);
    vec2 delta=(mat3(modelViewMatrix)*tangent).xy;
    vec2 N=normalize(vec2(-delta.y,delta.x)+vec2(.0001));
    float size=length(modelViewMatrix[0].xyz);
    eye.xy+=N*position.y*radius*size;
    gl_Position=projectionMatrix*eye;
    float lit=target.x>=1.?1.:1.-smoothstep(.18,.93,age-last.w);
    if(forked)lit*=.6*(1.-smoothstep(.57,1.,u));
    float channel=target.x>=1.?peak(fract(u-age*2.+.5)-.5,18.)*.56:peak((1.-u)-after*5.7,8.)*step(0.,after);
    alpha*=smoothstep(.0,.12,p.y);
    beam=vec4(position.y,u,alpha*lit,voltage);
    profile=vec3(channel,stage,forked?1.:0.);
  }
`,Qr=`
  varying vec4 beam;
  varying vec3 profile;
  void main(){
    float d=abs(beam.x),branch=profile.z;
    float aa=clamp(.66*fwidth(beam.x),.008,.41);
    float fil=1.-smoothstep(.019,.059+aa,d);
    fil*=.091/max(.091,aa+.04);
    float haze=exp(-d*5.)*(1.-smoothstep(.68,1.,d));
    float power=beam.w*(1.+.36*profile.x);
    float pulse=.85+.15*sin(beam.y*28.-age*TAU*13.);
    float feather=haze*(.41+branch*.15);
    vec3 rgb=deep*.6+mid*(.78+1.47*haze)*pulse;
    rgb+=tip*(.58*haze+fil*1.85+profile.x*.55);
    emit(rgb*power,beam.z*(feather+fil));
  }
`;var en=`
  attribute vec4 first,last;
  varying vec4 power;
  varying vec2 uv0;
  void main(){
    float on=last.x,off=last.y,kind=last.z;
    float e=(age-on)*period;
    float alpha=rise(on,on+.037,age)*(1.-rise(off-.075,off,age));
    if(off==1.)alpha=1.;
    if(kind>0.)alpha=step(.0,e)*(1.-smoothstep(.15,.83,e));
    if(alpha<.001){gl_Position=vec4(-2.,-2.,0.,1.);return;}
    float size=first.w*(kind>0.?.75+1.85*(1.-exp(-4.3*max(.0,e))):1.6+.42*charge);
    vec3 world=first.xyz;
    vec4 view=modelViewMatrix*vec4(world,1.);
    uv0=position.xy;
    if(kind==2.){
      world.xz+=position.xy*size;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
    }else{
      view.xy+=position.xy*size*length(modelViewMatrix[0].xyz);
      gl_Position=projectionMatrix*view;
    }
    power=vec4(alpha,e,kind,last.w);
  }
`,tn=`
  varying vec4 power;
  varying vec2 uv0;
  void main(){
    float d=length(uv0);
    if(d>1.)discard;
    float theta=atan(uv0.y,uv0.x+.00001);
    float t0=power.y;
    float veil=exp(-d*d*5.)*(1.-smoothstep(.71,1.,d));
    float glow=exp(-d*7.);
    float x=exp(-abs(uv0.y)*87.)*(1.-smoothstep(.09,.95,abs(uv0.x)));
    float star=pow(.5+.5*cos(6.*theta+.55*sin(theta*21.)+power.w),7.);
    if(power.z==2.){
      float tick=sqrt(sat(t0/.85));
      float rip=peak(d-.76*tick+.014*sin(23.*theta+9.*d),52.);
      float rays=pow(.5+.5*cos(29.*theta+sin(7.*theta+11.*d)*3.),8.);
      float split=peak(abs(fract(theta*2.7+.13*sin(d*21.+theta*2.))-.5)*d,93.);
      float light=.48*veil+.74*rip+.63*rays*veil+split*(1.-smoothstep(.28,.92,d));
      emit((mid*(.44+light)+tip*.21)*volt,power.x*light);
    }else if(power.z==1.){
      float light=2.1*glow+veil*.39+x*.73+star*glow;
      emit((mid*(.58+glow*.84)+tip*(x+glow))*volt,power.x*light);
    }else{
      float rim=peak(d-.23,50.);
      float core=1.-smoothstep(.02,.17,d);
      float flicker=.88+.12*sin(17.*theta+t*15.+power.w);
      float light=(.67*veil+glow+core+star*glow+.56*x+rim*.36)*flicker;
      vec3 c=mid*.84+tip*(glow+core+x*.41+rim*.53);
      emit(c*volt,power.x*light*(.74+.28*charge));
    }
  }
`,an=`
  attribute vec4 first,last;
  varying vec3 q;
  void main(){
    float life=last.x,idx=last.y;
    float h=hash(idx),f=hash(idx+73.),j=hash(idx+129.),a=h*TAU;
    bool continuous=last.z>.5;
    float sec=(age-first.w)*period;
    float u=continuous?fract(age*2.+f):(sec-j*.046)/life;
    if(u<=0.||u>=1.){gl_Position=vec4(-2.,-2.,0.,1.);return;}
    vec3 dir=vec3(cos(a),2.42*f-1.21,sin(a));
    if(first.y<.3)dir.y=abs(dir.y)+.61;
    vec3 vel=dir*(.55+2.67*j);
    vec3 p=first.xyz;
    if(continuous){
      p+=vel*(.63+.42*sin(TAU*u))+.42*spin(a+age*TAU,1.,u);
      p.y+=u*.61;
    }else{
      p+=vel*(1.-exp(-2.87*u))*.82;
      p.y-=3.26*u*u;
    }
    p.xz+=breeze*.12*u*u;
    vec4 eye=modelViewMatrix*vec4(p,1.);
    vec2 V=(mat3(modelViewMatrix)*(vel-vec3(0.,2.83*u,0.))).xy;
    vec2 D=normalize(V+vec2(.0001));
    float width=(.011+.024*j)*(continuous?.84:1.);
    float height=continuous?width:width*(1.+5.*(1.-u)*f);
    eye.xy+=(D*position.x*height+vec2(-D.y,D.x)*position.y*width)*length(modelViewMatrix[0].xyz);
    gl_Position=projectionMatrix*eye;
    float m=continuous?sin(u*3.141593)*.48:1.-smoothstep(.18,.98,u);
    q=vec3(position.xy,m*smoothstep(.03,.14,p.y));
  }
`,on=`
  varying vec3 q;
  void main(){
    float d=dot(q.xy,q.xy);
    emit(mix(tip*1.38,mid,sat(d))*volt,exp(-3.85*d)*q.z);
  }
`,sn=`
  varying vec3 localPosition,eyePosition;
  void main(){
    localPosition=position;
    float radius=k==11.?1.77:k==10.?.39+.7*charge:k==17.?.53:.84;
    vec4 v=modelViewMatrix*vec4(position*radius+vec3(0.,k==17.?.61:2.65,0.),1.);
    eyePosition=v.xyz;
    gl_Position=projectionMatrix*v;
  }
`,rn=`
  varying vec3 localPosition,eyePosition;
  void main(){
    vec3 N=normalize(cross(dFdx(eyePosition),dFdy(eyePosition))+vec3(.00001));
    float fres=pow(max(0.,1.-abs(dot(N,normalize(-eyePosition)))),2.);
    vec3 p=localPosition;
    float a=atan(p.x,p.z+.001);
    float field=p.y*17.+3.*sin(4.*a+p.y*7.+TAU*age)+1.2*sin(13.*a+TAU*age*2.);
    float fork=pow(.5+.5*sin(field+4.*TAU*age),11.);
    float intensity=.16+fres*.75+.41*fork;
    float life=k==11.?1.:charge;
    vec3 c=mix(deep,mid,.52+.31*fork)+tip*fres*.51;
    emit(c*volt,life*intensity);
  }
`,ts=`
  varying vec3 localPosition,eyePosition;
  void main(){
    localPosition=position;
    vec4 v=modelViewMatrix*vec4(position,1.);
    eyePosition=v.xyz;
    gl_Position=projectionMatrix*v;
  }
`,as=`
  varying vec3 localPosition,eyePosition;
  void main(){
    vec3 N=normalize(cross(dFdx(eyePosition),dFdy(eyePosition))+vec3(.00001));
    vec3 V=normalize(-eyePosition);
    float rim=pow(max(.0,1.-abs(dot(N,V))),3.);
    float spec=pow(abs(dot(N,normalize(V+vec3(-.43,.95,.6)))),17.);
    float glow=k==16.?exp(-abs(localPosition.y-.24-4.88*age)*3.):.24+.13*cos(localPosition.y*13.-TAU*age);
    vec3 col=vec3(.16,.11,.08)*(.6+.31*N.y)+mid*(glow*.76+rim*.31)+tip*(spec+.27*rim);
    emit(col,.97);
  }
`,nn=`
  attribute vec4 first,last;
  varying vec2 uv0;
  varying vec4 drift;
  void main(){
    vec3 world=first.xyz;
    world.xz+=breeze*.035*(age-.5);
    float flash=0.;
    for(int i=0;i<3;i++){
      float contact=i==0?.30:i==1?.46:.69;
      float dt=age-contact;
      float x=i==0?0.:i==1?-1.42:.67;
      flash+=peak(dt,19.)*peak(x-world.x,.68);
    }
    vec4 eye=modelViewMatrix*vec4(world,1.);
    eye.xy+=position.xy*vec2(1.37,.61)*first.w*length(modelViewMatrix[0].xyz);
    gl_Position=projectionMatrix*eye;
    uv0=position.xy;drift=vec4(last.xy,flash,first.w);
  }
`,ln=`
  varying vec2 uv0;
  varying vec4 drift;
  float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    float z=i.x+73.*i.y;
    return mix(mix(hash(z),hash(z+1.),f.x),mix(hash(z+73.),hash(z+74.),f.x),f.y);
  }
  void main(){
    vec2 p=uv0;
    vec2 q=p*vec2(3.77,2.1)+drift.xy*14.-vec2(.37*t,.18*t);
    float mist=noise(q)*.61+noise(q*2.1+.23*t)*.28+noise(q*5.1)*.11;
    float d=length(p)+.68*(.57-mist);
    float fade=1.-smoothstep(.49,.98,d);
    fade*=1.-smoothstep(.73,1.,max(abs(p.x),abs(p.y)));
    float light=mist*mist*(.73-.33*p.y)+drift.z*1.3;
    vec3 c=mix(vec3(.012,.019,.042),mid*.47,sat(light));
    c+=tip*drift.z*mist*.51;
    emit(c,fade*(.31+.47*mist));
  }
`;var os=[[-3.94,1.94,.37],[-2.14,3.54,-1.13],[.12,1.27,1.31],[2.12,4.14,-.94],[3.82,1.99,.76]];function cn(s){let t=[],e=(a,o,l=.74,f="impact")=>t.push({at:a,type:f,point:o,power:l,span:f==="wave"?.51:.24,x:o[0]*.15,y:o[1]<.35?-.9:.26});if(s===0&&(e(.3,[0,.15,0],.86),e(.46,[-1.42,.15,-.54],.68),e(.69,[.67,.15,.43],1.18,"blast")),s===2&&e(.39,[0,.11,0],.96),s===6&&e(.55,[3.57,2.52,0],.9),s===7&&os.slice(1).forEach((a,o)=>e(.35+o*.13,a,.44)),s===9&&e(.32,[.67,2.4,0],.29),s===10&&e(.54,[0,2.65,0],1.19,"blast"),s===13&&e(.17,[0,.15,0],.33),s===14)for(let a=-2;a<=2;a++)e(.49+.029*(a+2),[a*1.52,.13,.86*Math.cos(a*2)],.43);if(s===17&&e(.36,[0,.38,0],.85,"wave"),s===18)for(let a=0;a<7;a++)e(.22+.095*a,[-3.6+1.2*a,.13,1.12*Math.sin(a*2.7)],.52);return t}var{sin:$a,cos:jo,PI:r1}=Math,ro=2*r1,Io=(s,t,e)=>[jo(s)*t,e,$a(s)*t],Ca=[0,2.65,0];function Ps(s){let t=[],e=[],a=cn(s);function o(c,d,n=0,h=0,w=1,G=1,M=0,v=0,T=1){t.push({a:c,b:d,from:n,to:h,off:w,w:G,m:M,i:v,n:T})}function l(c,d,n=0,h=1){e.push({p:c,size:d,on:n,off:h})}let f=[0,5.87,0],p=[0,.17,0];if((s===0||s===2||s===18)&&a.forEach(({point:c,at:d},n)=>{let w=[c[0]+(s===2?.78:.48*$a(n*9.34)),5.94,-.34],G=s===18?.175:s===0?.225:.39;o(w,c,d-(s===18?.115:s===0?.123:.2),d,d+G,1.35),l(w,s===18?.41:.66,Math.max(0,d-.25),d+G)}),s===1||s===5||s===6||s===9){let c=s===9?.67:3.57,d=s===1?f:[-c,s===9?2.4:2.52,0],n=s===1?p:[c,d[1],0],h=s===6;if(l(d,h?.65:.27),l(n,.23),o(d,n,h?.39:s===9?.16:0,h?.55:s===9?.32:0,s===9?.81:h?.86:1,h?1.54:1),h)for(let w=0;w<3;w++)o(d,n,.42,.55,.81,.62,8,w,3)}if(s===3||s===14){let d=s===3?[.12,2.32,0]:[.17,3.54,.18];o(s===3?p:f,d,.18,s===3?.36:.31,.83,1.27);for(let n=0;n<(s===3?3:5);n++){let h=s===3?[(n-1)*2.6,5.78-.33*n,$a(n*3.94)]:a[n].point,w=s===3?.59+.027*n:a[n].at;o(d,h,s===3?.36:.31,w,.83,.88),s===3&&l(h,.37,w-.04,.88)}l(s===3?p:f,.44,0,.81)}if(s===4){l(p,.39),l(f,.39);for(let c=0;c<2;c++)o(p,f,0,0,1,.95,1,c,2)}if(s===7&&os.forEach((c,d)=>{l(c,.4,d===0?0:.14+d*.13,.96),d&&o(os[d-1],c,.22+.13*(d-1),a[d-1].at,.94,.98)}),s===8){let c=[0,3.52,0];l(c,.83);for(let d=0;d<7;d++)o(c,Io(d*ro/7,3.31,2.39+2.06*$a(d*1.41)),0,0,1,.83,0,d,7);o(p,c,0,0,1,.49,9)}if(s===10){l(Ca,.97,0,.8);for(let c=0;c<6;c++){let d=ro*c/6,n=[2.6*jo(d),2.65+2.42*$a(d),.9*jo(c*4.32)];l(n,.32,0,.72),o(n,Ca,.17+c*.017,.43,.65,.6)}for(let c=0;c<13;c++){let d=ro*c/13;o(Ca,[4.11*jo(d),2.65+2.48*$a(d),1.81*$a(c*4.65)],.54,.63,.94,.91)}}if(s===11){l(Ca,.72);for(let c=0;c<8;c++)o(Ca,Ca,0,0,1,.67,2,c,8);for(let c=0;c<4;c++)o(Ca,Io(c*ro/4,3.11,2.52+1.68*jo(c*3.1)),0,0,1,.54,0,c,4)}if(s===12)for(let c=0;c<7;c++)o(p,f,0,0,1,.74,3,c,7);if(s===13){l(p,.73,.01,.68);for(let c=0;c<10;c++)o(p,Io(c*ro/10,3.5+.81*$a(c*2.7),.12),.17,.54+.08*$a(c),.98,.67,0,c,10)}if(s===15){for(let c=0;c<8;c++)o(Io(c*ro/8,2.38,.29),Io(c*ro/8,2.38,4.76),0,0,1,.57);for(let c=0;c<2;c++)o([0,c?.29:4.76,0],Ca,0,0,1,.81,4,c,2)}if(s===16&&o(p,f,0,0,1,1.22,5),s===17){l([0,.44,0],.72,0,.65);for(let c=0;c<3;c++)o(p,f,.36,.36,.96,.83,6,c,3)}if(s===19)for(let c=0;c<4;c++)o(p,f,0,0,1,.72,7,c,4);return{paths:t,poles:e,hits:a}}var{cos:Qf,sin:e3,PI:n1,min:t3,max:a3,floor:o3}=Math,s3=2*n1;function ss(s,t,e){let a=new wt.InstancedBufferGeometry().copy(s);return s.dispose(),a.instanceCount=e.length,t.forEach((o,l)=>{let f=new Float32Array(4*e.length);for(let p=0;p<e.length;p++)f.set(e[p].slice(l*4,l*4+4),p*4);a.setAttribute(o,new wt.InstancedBufferAttribute(f,4))}),a}function fn(s,t){let e=t.variant,a=t.duration,o=t.quality==="eco"?Math.max(2,t.lod|0):t.lod|0,{paths:l,poles:f,hits:p}=Ps(e),c=b=>({value:b}),[d,n,h]=t.colors.map(b=>c(new wt.Color(b))),w={t:c(0),age:c(0),k:c(e),period:c(a),seed:c((t.seed??t.id)%293),volt:c((t.voltage??1)*(t.style==="natural"?.81:1)),stroke:c(t.width??1),chaos:c(t.turbulence??1),breeze:c(new wt.Vector2),endFade:c(1),charge:c(0),deep:d,mid:n,tip:h};function G(b,F,z,O,ie,ae=!0){let N=new wt.ShaderMaterial({uniforms:w,transparent:!0,side:wt.DoubleSide,forceSinglePass:!0,depthWrite:!1,blending:ae?wt.AdditiveBlending:wt.NormalBlending,vertexShader:Ss+z,fragmentShader:Ss+Kr+O}),W=new wt.Mesh(F,N);return W.name=b,W.renderOrder=ie,W.frustumCulled=!1,s.add(W),W}let M=[],v=[],T=[],m=[1,.72,.51,.28][o],A=Math.max(0,Math.round((t.branches??7)*m)),S=(t.density??1)*m;l.forEach(({a:b,b:F,from:z,to:O,off:ie,w:ae,m:N,i:W,n:U},E)=>{let oe=[...b,z,...F,O,ie,ae,N,W,U,31.7*E+7];if(M.push([...oe,0,0]),N!==9)for(let X=E;X<A*(l.length>1?2:1);X+=l.length)M.push([...oe,X+1,0]),o<2&&X%2===0&&M.push([...oe,X+1,1])});let k=b=>new wt.PlaneGeometry(2,2,b||1,1);if(e===0){let b=[];for(let F=0;F<Math.ceil(m*23);F++){let z=.391*F%1,O=.618*F%1;b.push([(z-.5)*6.23,5.99+.36*Math.cos(F*2.7),1.79*(O-.5),1.07+.56*O,z,O,0,0])}G("Thunderhead",ss(k(),["first","last"],b),nn,ln,2,!1)}G("Leader paths and corona",ss(k([119,88,57,35][o]),["first","last","target","branch"],M),Jr,Qr,5);function u(b,F,z,O){for(let ie=0;ie<z;ie++)T.push([...b,F,.46+.48*(ie*.618%1),T.length+1,+O,0])}for(let{p:b,size:F,on:z,off:O}of f)v.push([...b,F,z,O,0,v.length]);for(let{at:b,point:F,power:z}of p)v.push([...F,z,b,1,1,v.length]),F[1]<.5&&v.push([F[0],.122,F[2],z*1.31,b,1,2,v.length]),u(F,b,Math.floor(214*S*z),!1);if(p.length||u(Ca,0,Math.ceil(174*S),!0),v.length&&G("Terminal light and scorch",ss(k(),["first","last"],v),en,tn,6),T.length&&G("Ion spray",ss(k(),["first","last"],T),an,on,7),[10,11,17].includes(e)&&G("Charged dielectric",new wt.SphereGeometry(1,Math.ceil(60*m),Math.ceil(34*m)),sn,rn,4),e===8){let b=new wt.CylinderGeometry(.31,.38,3.37,Math.ceil(48*m)).translate(0,1.71,0),F=new wt.TorusGeometry(.74,.218,14,Math.ceil(62*m)).rotateX(Math.PI*.5).translate(0,3.44,0);G("Insulated coil",b,ts,as,2,!1),G("Toroidal electrode",F,ts,as,3,!1)}if(e===16)for(let b of[-1,1]){let F=new wt.CylinderGeometry(.041,.059,5.55,14).rotateZ(-b*Math.atan(.33)).translate(b*1.33,2.64,0);G("Diverging electrode",F,ts,as,3,!1)}let x=wt.MathUtils.smoothstep;return(b,F=0,z=0)=>{let O=t.loop?b/a%1:Math.max(0,Math.min(1,b/a));w.t.value=O*a,w.age.value=O,w.breeze.value.set(F,z),w.charge.value=t.loop?.64+.31*Math.cos(O*Math.PI*4):x(O,0,.33)*(1-x(O,e===17?.36:.54,e===17?.61:.82)),w.endFade.value=t.loop?1:x(O,0,.117)*(1-x(O,.82,1))}}var pn={vault:qr,bastion:Ur,fracture:Zr,electric:fn};import*as ja from"three";import*as At from"three";function dn(s,t){let{kind:e,id:a=1,seed:o=1,colors:l,style:f="stylized",density:p=1,turbulence:c=1,mod:d=!1}=t,n=f==="cinematic",h=t.quality==="eco"||t.lod>=2,w=[1,.84,.62,.44][t.lod]??1,G={time:{value:0},wind:{value:new At.Vector2},code:{value:a},turb:{value:c},mode:{value:n||f==="natural"?0:f==="toon"?2:1},extra:{value:d?1:0},base:{value:new At.Color(l[0])},mid:{value:new At.Color(l[1])},tip:{value:new At.Color(l[2])},grain:{value:null}},M=((o|0)^Math.imul(a,456791))>>>0,v=()=>(M=Math.imul(M,1664525)+1013904223>>>0)/4294967296;function T(){let E=new Uint8Array(16384);for(let X=0;X<E.length;X++)E[X]=v()*256;let oe=new At.DataTexture(E,128,128,At.RedFormat);return oe.wrapS=oe.wrapT=At.RepeatWrapping,oe.magFilter=oe.minFilter=At.LinearFilter,oe.needsUpdate=!0,oe}let m=`
    uniform float time,code,turb,mode,extra;
    uniform vec2 wind;
    uniform vec3 base,mid,tip;
    varying vec4 info;
    varying vec2 coord;
    const float tau=6.28318530718;
    float sat(float a){return clamp(a,0.,1.);}
    float bell(float a){return max(0.,4.*a*(1.-a));}
    float fade(float a){return smoothstep(0.,.09,a)*(1.-smoothstep(.68,1.,a));}
    vec2 polar(float a){return vec2(cos(a),sin(a));}
    mat2 spin(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    vec3 palette(float h){return mix(mix(base,mid,sat(2.*h)),tip,sat(2.*h-1.));}
  `,A=0;function S(E,oe,X,R=6,Z=1,D=!1){let _=n&&["wind","motes","fireflies","stars","shards","leaves"].includes(e)?t.quality==="eco"?1.3:e==="leaves"?1.65:2.55:1,B=D?E:Math.max(1,Math.round(E*_*p*(d?.44:1)));Z>12&&(Z=Math.max(9,Math.ceil(Z*w)));let i=new At.InstancedBufferGeometry,r=[],C=[];for(let $=0;$<=Z;$++){let q=$*2,L=2*$/Z-1;r.push(L,-1,0,L,1,0),$<Z&&C.push(q,q+2,q+1,q+1,q+2,q+3)}i.setAttribute("position",new At.Float32BufferAttribute(r,3)),i.setIndex(C);let g=new Float32Array(B*4),Y=new Float32Array(B*4);for(let $=0;$<B;$++)g.set([v(),v(),v(),v()],$*4),Y.set([v(),v(),($+.5)/B,$],$*4);i.setAttribute("randoms",new At.InstancedBufferAttribute(g,4)),i.setAttribute("offsets",new At.InstancedBufferAttribute(Y,4)),i.instanceCount=B;let j=X.includes("n2(");j&&!G.grain.value&&(G.grain.value=T());let P=new At.ShaderMaterial({uniforms:G,side:At.DoubleSide,transparent:!0,depthWrite:!1,toneMapped:!1,vertexShader:m+`
        attribute vec4 randoms,offsets;
        void main(){
          float t=time, a=randoms.x,b=randoms.y,c=randoms.z,d=randoms.w;
          float e=offsets.x,f=offsets.y,i=offsets.z,j=offsets.w;
          float r=fract(a+t*.5), h=c, alpha=1., angle=0.;
          float v=(position.x+1.)*.5, w=position.y;
          vec3 p=vec3(0.);
          vec2 sz=vec2(.1);
          coord=position.xy;
          bool flatOnGround=false;
          ${oe}
          info=vec4(r,h,alpha,e);
          vec2 q=spin(angle)*(position.xy*sz);
          if(flatOnGround) p.xz+=q;
          vec4 mv=modelViewMatrix*vec4(p,1.);
          if(!flatOnGround) mv.xy+=q*length(modelViewMatrix[0].xyz);
          gl_Position=projectionMatrix*mv;
        }`,fragmentShader:m+(j?`
        uniform sampler2D grain;
        float n2(vec2 xy){
          vec2 u=fract(xy);
          return texture2D(grain,(floor(xy)+.5+u*u*(3.-2.*u))/128.).r;
        }`:"")+`
        float edge(float x,float dist){
          float aa=max(.008,.66*fwidth(dist));
          return 1.-smoothstep(x-aa,x+aa,dist);
        }
        void main(){
          vec2 q=coord;
          float r=info.x,h=info.y,k=info.w,alpha=info.z,l=length(q);
          vec3 col=palette(h);
          ${X}
          if(alpha<.003)discard;
          gl_FragColor=vec4(col,sat(alpha));
          #include <colorspace_fragment>
        }`});P.forceSinglePass=!0,j&&(A++,P.addEventListener("dispose",()=>{--A===0&&G.grain.value.dispose()}));let V=new At.Mesh(i,P);V.frustumCulled=!1,V.renderOrder=R,V.name="VFX \xB7 "+e,s.add(V)}let k=`
    float g=max(0.,1.-l);
    col=mix(col,tip,smoothstep(.35,.91,g));
    alpha*=g*g;
  `,u=`
    float glint=abs(q.x*q.y)*46.+l;
    float core=edge(.94,glint);
    float glow=max(0.,1.-l);
    col=mix(col,tip,core);
    alpha*=core+glow*glow*(mode==2.?.15:.85);
  `,x=`
    float stretch=sat(.21+.74*k+.28*abs(2.*r-1.));
    vec2 p=q*vec2(1.,.94);
    float head=length(p-vec2(0.,.19))-.65;
    float tail=length(p-vec2(0.,clamp(p.y,-.79*stretch,.17)))-(.43+.4*p.y)*stretch;
    float d=min(head,tail)-.16*pow(sat(1.-abs(head-tail)/.64),2.);
    float f=sat(1.+d*1.63);
    float caustic=edge(.123,abs(d+.14))*(.36+.6*sat(.28-p.y));
    float spec=edge(.13,length((p-vec2(-.28,.45))*vec2(1.13,.77)));
    float rim=edge(.052,abs(d+.038));
    if(mode==2.){
      col=mix(base,mid,step(.03,p.y-f*.18));
      col=mix(col,tip,sat(caustic*.8+spec+rim*.58));
      alpha*=.96;
    }else{
      col=mix(base,mid,.39+.47*sat(.46+p.y-.58*f));
      col=mix(col,palette(h),.29)+tip*(.4*f*f+caustic*.75+1.57*spec+.32*rim);
      alpha*=.58+.39*f+spec;
    }
    alpha*=edge(0.,d);
  `,b=`
    float g=max(0.,1.-l);
    float d=length(vec2(q.x,q.y-clamp(q.y,-.45,.42)))-(.17+.088*q.y);
    float core=edge(.01,d);
    col=mix(mid,palette(.65+.4*h),core)*(.84+.76*edge(-.07,d));
    alpha*=.72*g*g+core;
  `,F=`
    vec2 z=vec2(q.x*1.64,q.y*1.47);
    float a=length(z-vec2(.33,.22))-.74;
    float b=length(z-vec2(-.51,.06))-.61;
    float c=length(z-vec2(.07,-.39))-.65;
    float field=min(a,min(b,c));
    float rims=min(abs(a+.08),min(abs(b+.08),abs(c+.08)));
    float glint=edge(.085,rims);
    col=mix(mid,tip,sat(.34+.6*q.y+glint*.71));
    alpha*=edge(.0,field)*(.36+.51*glint+.14*sat(q.y+.5));
  `,z=`
    float across=abs(q.y);
    float ripple=.11*sin(14.*q.x-7.*time+k*19.)+.043*sin(35.*q.x+k*13.);
    float distanceToLip=across-.78-ripple;
    float reflected=edge(.08,abs(distanceToLip+.13));
    float fillet=edge(.07,abs(q.y-.31-ripple));
    col=mix(palette(h*.68),tip,sat(reflected+fillet*.49+across*.23));
    alpha*=edge(0.,distanceToLip);
  `,O=`
    vec2 u=q*2.7+vec2(k*77.,-time*.43);
    float n=n2(u)*.53+n2(u*2.3+time*.36)*.3+n2(u*4.9)*.17;
    float dist=l-(n-.5)*.49;
    float z=sat(1.-dist+.16*q.y);
    col=mix(palette(h*.68),tip,(.1+.52*n)*z);
    if(mode==2.){
      alpha*=edge(.77,dist)*.89;
      col=palette(h*.44+step(.52,z)*.28+step(.69,z)*.17);
    }else{
      alpha*=mode==1.?smoothstep(.02,.49,1.-dist)*(.42+.66*n):sat((1.-l)*1.6*n+.48*n-.29)*edge(1.,l);
    }
  `,ie=`
    float a=atan(q.y,q.x);
    float wave=sin(a*5.+time*2.7+k*17.)+.43*sin(a*13.-time*2.);
    float d=l-.84-(.011+.009*turb)*wave;
    float mainRing=edge(.024,abs(d));
    float broken=edge(.009,abs(d+.109+.021*wave))*smoothstep(-.64,.18,wave);
    float wake=edge(.007,abs(d-.058))*(.48+.38*sin(17.*a+time*3.));
    float bead=length(vec2(fract(a*7.63944)-.5,d*9.+.39));
    float foam=edge(.21,bead)*smoothstep(-.38,.73,wave);
    col=mix(mid,tip,sat(.27+.26*cos(a*3.+r*tau)+foam+.43*mainRing));
    alpha*=mainRing+.83*broken+wake+foam+.21*max(0.,1.-l);
  `,ae=(E=5)=>S(E,`
    r=fract(t*.61+i);
    flatOnGround=true;
    float rad=.1+2.35*pow(r,.74);
    sz=vec2(rad);
    p.y=.047+.01*e;
    p.xz+=wind*r*.038;
    alpha=fade(r)*(.95-.32*extra);
    if(code==42.)p.y=1.6;
    if(code==966.)p.y+=1.8*r;
  `,ie,3),N=()=>S(1,`
    flatOnGround=true;p.y=.028;sz=vec2(2.42);
  `,`
    vec2 uv=q*3.1+wind*.07*time;
    float n=n2(uv+time*.34)+.5*n2(uv*2.1-time*.51);
    float rad=l+.12*n;
    float wave=.5+.5*sin(n*14.+rad*19.-time*2.);
    float foam=smoothstep(.90,.99,wave);
    col=palette(.14+.24*wave+.34*foam+.16*n);
    alpha*=edge(.98,rad)*(.74+.22*foam);
  `,1,1,!0),W=(E=130)=>S(E,`
    r=fract(t*(.8+.51*b)+a);
    p.xz=polar(tau*c)*(.21+r*(.7+1.6*d))+wind*r*r*.12;
    p.y=.06+bell(r)*(.13+.8*e);
    sz=vec2(.022+.044*f,.039+.055*f);
    vec2 outflow=polar(tau*c)*(.7+1.6*d)+wind*.24*r;
    vec3 velocity=mat3(modelViewMatrix)*vec3(outflow.x,(4.-8.*r)*(.13+.8*e),outflow.y);
    angle=-atan(velocity.x,velocity.y+.00001);
    alpha=fade(r);h=.52+.47*b;
  `,x,8),U=(E=136)=>S(E,`
    r=fract(a+t*(.4+.42*b));
    float high=r*(2.5+2.1*e);
    float turn=tau*(c+r*(.29+e*.24));
    float rad=(.2+1.2*f)*(.48+r);
    if(code==412.){
      turn=tau*(a+c+r*1.14);
      rad=(.44+d*.68)*(1.+r*1.63);
      high=r*5.25;
    }
    p.xz=polar(turn)*rad+(wind*.24*r*r)+polar(t*2.+b*tau)*.09*turb;
    p.y=.04+high;
    angle=atan((.72*sin(turn)-wind.x*.16),1.);
    sz=vec2(.027+.057*d,.046+.1*d)*(1.-r*.58);
    h=.5+.5*f;alpha=fade(r)*(.83+.17*cos(t*13.+c*17.));
  `,b,10);if(e==="steps")S(6,`
      r=fract(t*.36-j/6.);
      float foot=mod(j,2.)-.5;
      flatOnGround=true;sz=vec2(.25,.42);angle=-1.05+foot*.25;
      p=vec3((j-2.5)*.61+foot*.22,.05,(2.5-j)*.37+foot*.5);
      alpha=fade(r)*.95;
    `,`
      float toe=length((q-vec2(0.,-.36))*vec2(1.17,1.8));
      float heel=length((q-vec2(0.,.57))*vec2(1.45,2.7));
      float sole=min(toe,heel);
      ${n?`
      float grit=n2(q*73.+k*8.)*.55+.45*n2(q*12.);
      float lugs=step(.54,fract((q.y-.32*abs(q.x)) *8.));
      float shape=edge(.79+grit*.19,sole);
      float rim=edge(.96+grit*.16,sole)-shape;
      float pressure=shape*(.55+.45*grit)*(1.-.56*lugs);
      col=palette(.17+grit*.23)*(.09+rim*.98+grit*.23)+tip*rim*.22;
      alpha*=min(1.,pressure+rim*.61);
      `:`
      float groove=step(.49,fract((q.y+abs(q.x)*.18)*3.));
      col=palette(.09+.4*groove+.34*smoothstep(.77,1.,sole)+.2*(1.-r));
      alpha*=edge(.94,sole);
      `}
    `,3,1,!0),S(42,`
      float boot=mod(j,6.);
      r=fract(t*.36-boot/6.-a*.033);
      float foot=mod(boot,2.)-.5;
      p=vec3((boot-2.5)*.61+foot*.22,.05+.85*r,(2.5-boot)*.37+foot*.5);
      p.xz+=polar(c*tau)*(.15+.45*r)+wind*.21*r;
      sz=vec2(.12+.18*r);angle=t*.68+b*tau;
      alpha=fade(r)*max(0.,.62-1.1*r);
    `,O);else if(e==="dust"||e==="smoke"||e==="mist"){let E=e==="dust",oe=e==="mist",X=E?`
      float walk=code<27.?1.:0.;
      float phase=floor(c*4.);
      r=fract(t*(walk==1.?.59:.75)-phase*.25*walk-a*.18);
      p.xz=polar(tau*b)*(.13+(1.-pow(1.-r,3.))*(.36+1.76*d)*(1.-.52*walk));
      p.xz+=vec2(.77,-.44)*(phase-1.5)*walk;
      p.xz+=wind*.14*r*r;
      p.y=.08+r*(.4+.87*f)+.17*bell(r);
      sz=vec2(.19+.71*r)*(.65+.64*e);
      alpha=fade(r)*(1.-.52*r)*.73;
    `:oe?`
      r=fract(a+t*(.096+.072*e));
      vec2 dir=normalize(wind+vec2(.0001));
      p.xz=polar(c*tau)*sqrt(f)*(3.+e*2.)+(r-.5)*wind*.64;
      p.xz+=polar(b*tau+t*.55)*.34*turb;
      p.y=.18+b*.84+.16*sin(c*8.+t);
      if(code==91.||code==92.){p.y+=3.8;if(code==92.)p.x+=sign(p.x)*2.5*(1.+sin(t));}
      sz=vec2(1.6+1.3*d,.63+.64*d);
      alpha=fade(r)*(.28+.26*e);
    `:`
      r=fract(a+t*(.18+.18*e));
      p.xz=polar(b*tau+t*.25)*(.08+.39*f+r*.59);
      p.xz+=wind*.47*r*r+polar(d*tau+r*8.-time*.72)*(.32*r+.08)*turb;
      p.y=.14+r*(3.46+1.24*c);
      if(code==125.||code==126.||code==232.||code==460.){
        p.y=1.3+r*.78+.23*sin(t+c*tau);
        p.x+=3.86*r-1.74;
        if(code==126.)p.z+=sign(f-.5)*.38;
      }
      sz=vec2(.21+r*(.68+1.08*b))*(1.-.32*extra);
      angle=t*(d-.5)+c*tau;
      alpha=fade(r)*(.86-.46*r);
    `;S(E?66:oe?38:46,X,O,4),E&&S(115,X+`
      sz=vec2(.01+.036*f,.018+.058*d);
      p.y*=bell(r)*(1.+f);angle=d*tau+9.*r;alpha=fade(r);
    `,"alpha*=edge(.94,abs(q.x)+abs(q.y));",7)}else if(e==="ripple")!d&&[5,35,54,174,180,181,188,193,465,618,627].includes(a)&&N(),a===54?S(96,`
      r=fract(a+t*(1.+f));flatOnGround=true;p.xz=polar(c*tau)*sqrt(b)*2.;
      p.y=.06;sz=vec2(.08+r*.45);alpha=fade(r);
    `,ie,3):ae();else if(e==="splash")ae(3),[20,43,180,182,184,398,611,633].includes(a)?S(92,`
        r=fract(a+t*(.19+.23*d));
        p.xz=polar(b*tau)*(.26+f*1.36)+wind*r*r*.22+polar(r*11.+c*tau)*.18*turb;
        p.y=r*(2.8+1.9*e);sz=vec2(.035+b*b*.25)*(.49+r);
        alpha=fade(r);
      `,`
        float rim=smoothstep(.65,.94,l);
        float light=edge(.113,length(q-vec2(-.26,.59)));
        col=mix(palette(h*.49+.2),tip,rim*.9+light);
        alpha*=edge(.98,l)*(.26+.69*rim+light);
      `):(d||S(1,`
        r=fract(t*.79);
        float theta=tau*v, top=.5+.5*w;
        float petal=.5+.5*cos(11.*theta+.88*sin(5.*theta)+.94*r);
        float teeth=petal*petal*(.61+.39*sin(7.*theta+1.7*r));
        float crown=bell(sat(r*1.22));
        float reach=.13+1.73*pow(r,.66)+top*(.16+.42*crown+.37*teeth);
        p.xz=polar(theta)*reach+wind*.14*r*r;
        p.y=.049+top*crown*(.89+.31*petal+teeth*1.57+.21*sin(theta*4.+3.*r));
        sz=vec2(0.);
        h=.18+.49*top+.072*sin(13.*theta+8.*r);
        alpha=fade(r)*crown;
      `,`
        float y=.5+.5*q.y;
        float bend=.04*sin(23.*q.x+5.*r)+.038*sin(47.*q.x-8.*r);
        float x=q.x*9.+.12*sin(7.*y);
        vec2 cell=vec2(fract(x)-.5,2.38*(y-.43-bend));
        float erosion=.075+.15*smoothstep(.22,.71,r)+.082*cos(7.*floor(x));
        float dist=length(cell)-erosion;
        float lip=.95-y+bend;
        float highlight=edge(.055,abs(lip-.034))+.69*edge(.044,abs(dist-.04));
        float striation=edge(.047,abs(cell.x-.21+.086*sin(8.*y)));
        col=mix(palette(h),tip,sat(highlight+striation*.44));
        alpha*=edge(0.,-lip)*(1.-edge(0.,dist))*(.44+.3*y+.27*highlight);
      `,5,144,!0),!h&&!d&&S(91,`
        r=fract(t*.79-.12*a);
        float theta=tau*c;
        p.xz=polar(theta)*(.38+2.56*r+.27*d)+wind*.14*r*r;
        p.y=.09+bell(r)*(.15+.45*e);
        sz=vec2(.052+.19*b,.041+.11*b);
        h=.7+.3*f;alpha=fade(r)*.89;
      `,F,7),S(216,`
        r=fract(t*.79-a*.137);
        float velocity=.64+1.87*c;
        float height=.43+2.27*e;
        p.xz=polar(tau*b)*(.22+velocity*r)+wind*.17*r*r;
        p.y=.05+bell(r)*height;
        if(code==301.||code==302.||code==309.||code==310.){p.y+=1.2*(1.-r);p.x+=r*1.6;}
        vec2 outflow=polar(tau*b)*velocity+wind*.34*r;
        vec3 dir=mat3(modelViewMatrix)*vec3(outflow.x,height*(4.-8.*r),outflow.y);
        angle=-atan(dir.x,dir.y+.00001);
        float radius=.018+.087*f*f;
        sz=vec2(radius,radius*(1.12+.31*length(dir.xy)));
        alpha=fade(r);
      `,x,8),S(19,`
        r=fract(t*.79-a*.08);
        float z=max(.0,r-v*.31);
        float sp=.9+1.45*c;
        p.xz=polar(b*tau)*(.13+sp*z)+wind*.17*z*z;
        p.y=.035+bell(z)*(.89+1.67*e);
        p.xz+=polar(b*tau+1.571)*w*(.05+.19*d)*sin(3.14159*v)*(1.-r);
        sz=vec2(0.);h=.37+.46*v;alpha=fade(r)*.89;
      `,z,5,16));else if(e==="rain"||e==="snow"){let E=e==="snow",oe=a===60||a===61,X=E?a===57?520:1110:a===51?710:1780,R=`
      float speed=${E&&!oe?".123+b*.108":".94+b*.6"};
      r=fract(a+t*speed);
      p.xz=vec2((c-.5)*19.,(d-.5)*15.);
      vec2 drift=wind*.96;
      if(code==53.||code==58.||code==59.)drift+=vec2(3.8,1.);
      p.xz+=drift*(r-.5);
      p.y=9.*(1.-r)+.06;
      alpha=.54+.42*e;h=.55+.45*f;
    `;E&&!oe?S(X,R+`
        p.xz+=polar(t*1.78+c*tau)*(.13+.38*d)*turb;
        if(code==59.)p.y*=.19;
        angle=a*tau+t*d;sz=vec2(.026+.056*e*e)*(mode==2.?1.45:1.);
      `,`
        float a=abs(mod(atan(q.y,q.x)+tau/12.,tau/6.)-tau/12.);
        vec2 ray=l*polar(a);
        float trunk=length(ray-vec2(min(.81,ray.x),0.))-.081;
        vec2 limb=ray-vec2(.43,0.);
        vec2 axis=vec2(.78,.626);
        float branch=length(limb-axis*clamp(dot(limb,axis),0.,.31))-.056;
        float crystal=edge(0.,min(trunk,branch));
        col=mix(col,tip,crystal);
        alpha*=mode==0.?1.-smoothstep(.23,1.,l):sat(crystal+.36*(1.-l));
      `):oe?S(520,R+`
        if(r>.79)p.y=.07+bell((r-.79)/.21)*.58*e;
        else p.y=9.*(1.-r/.79)+.07;
        sz=vec2(code==60.?.03+.036*e:.078+.084*e);
      `,x):(S(X,R+`
        vec3 dir=mat3(modelViewMatrix)*vec3(-drift.x,9.,-drift.y);
        angle=-atan(dir.x,dir.y);
        sz=vec2(.008+.011*b,.089+.21*e);
        if(code==51.)sz*=.61;
        if(code==55.){sz=vec2(.073,.124)*(.5+e);p.z=4.;}
      `,a===55?x:`
        float shaft=length(vec2(q.x,q.y-clamp(q.y,-.71,.66)))-.33*(1.18-.64*q.y);
        col=mix(col,tip,edge(.14,length(q-vec2(0.,-.59))));
        alpha*=edge(.0,shaft)*(.69-.31*q.y);
      `,7),S(Math.floor(X/4),R+`
        r=fract(a+t*speed+.42)/.42;
        alpha*=r>1.?0.:fade(r);
        p.y=.047;p.xz+=drift*(1.-fract(a+t*speed));
        sz=vec2(.07+.22*r);flatOnGround=true;
      `,ie,3))}else if(e==="wind"||e==="leaves"){let E=`
      vec2 dir=length(wind)>.001?normalize(wind):vec2(1.,0.);
      vec2 side=vec2(-dir.y,dir.x);
      float speed=.23+.036*length(wind)+.12*d;
      r=fract(a+speed*t);
      float u=(r-.5)*8.;
    `;(e==="wind"||a===103||a===104)&&S(e==="wind"?13:5,E+`
        u+=(v-.5)*4.;
        float curl=smoothstep(-1.6,1.6,u)*tau;
        float amp=.24+.39*e;
        float thick=${n?"(.044+.089*b)":"(.014+.052*b)"}*w*bell(v);
        float puff=sin(1.48*u+6.*c+t)*.36;
        p.y=.72+b*3.1+(puff+amp*(1.-cos(curl)))*turb+thick;
        p.xz=dir*(u+sin(curl)*amp*turb)+side*((e-.5)*4.+.39*sin(u*.98+c*tau)-thick*.6);
        if(code==115.||code==146.)p.y*=.37;
        if(code==134.){p.x=sign(e-.5)*(3.+e);p.z=u;p.y=.55+b*4.+thick;}
        sz=vec2(0.);alpha=fade(r)*(.49+.38*c)*pow(bell(v),.46);
        h=.46+.53*v;
      `,n?`
        float a=n2(vec2(q.x*4.-time*2.35,k*47.));
        float w=q.y+.46*(a-.5);
        float n=n2(vec2(q.x*4.-time*3.1,w*7.+k*23.))*.65+.35*n2(vec2(q.x*9.-time*5.1,w*19.));
        col=mix(col,tip,.2+.46*n);
        alpha*=pow(max(.0,1.-abs(q.y)),1.6)*(.09+.4*n*n)+.16*exp(-abs(w)*56.)*a;
      `:"alpha*=edge(.99,abs(q.y));col=mix(col,tip,.45+.37*q.y);",5,60),n&&S(e==="wind"?75:29,E+`
      vec2 d2=dir*(u+.3*turb*sin(c*12.+t*2.))+side*(c-.5)*8.;
      p=vec3(d2.x,.22+(1.5+e*2.)*b+turb*.13*sin(t+u*1.7),d2.y);
      sz=vec2(1.46,.29)*(.43+.65*a);
      angle=.13*sin(3.*t+b*18.);
      h=.24+.6*e;alpha=fade(r)*.089;
    `,O,4),S(e==="wind"?82:110,E+`
      float spinAngle=t*(1.3+b)+c*tau;
      p.xz=dir*u+side*((e-.5)*5.2+.67*turb*cos(spinAngle));
      p.y=.37+b*4.+.4*sin(u*1.5+f*tau)*turb;
      if(code==103.||code==574.||code==11.){
        p.xz=polar(tau*c+r*7.)*(.46+e*1.64)+wind*.17*r;
        p.y=.16+4.*r+.21*sin(spinAngle);
      }
      if(code==104.||code==94.||code==143.||code==236.)p.y=4.8*(1.-r)+.32*sin(spinAngle);
      angle=t*(1.8+c*3.)+b*tau;
      sz=vec2(.064+.084*f,.036+.05*f)*vec2(1.,.31+.69*abs(cos(spinAngle)));
      alpha=fade(r);h=b;
    `+(e==="wind"?n?"sz*=.18;":"sz*=.29;":n?"sz*=.77;":""),e==="wind"?k:n?`
      float vein=q.y-.19*q.x*q.x;
      float xx=q.x;
      float grain=n2(q*32.+k*94.);
      float dist=abs(vein)*.92+xx*xx+grain*.11+.049*sin(xx*21.+vein);
      vec3 albedo=palette(.11+h*.53+.17*smoothstep(-.19,.06,vein));
      float grooves=fract(5.*(xx-abs(vein)*.58));
      float rib=(1.-smoothstep(.0,.13,grooves))*smoothstep(.0,.2,abs(vein));
      float spine=1.-smoothstep(.006,.065,abs(vein));
      float lit=.24+.42*grain+.21*sin(time*2.+k*11.)+.26*(1.-abs(xx));
      col=albedo*lit+tip*(rib*.11+spine*.24+.05*grain);
      if(code==104.||code==94.){dist=l+.31*max(0.,q.x-3.*abs(q.y));col=palette(.33+.5*h+.17*q.x)*lit;}
      if(code==133.||code==118.||code==137.)dist=max(abs(q.x),abs(vein))+.1*grain;
      if(code==144.||code==117.)dist=abs(vein)*2.1+q.x*q.x;
      alpha*=edge(.94,dist);
    `:`
      float bend=q.y-.19*q.x*q.x;
      float dist=abs(bend)*.98+q.x*q.x;
      col=palette(.06+h*.71+step(0.,bend)*.2);
      if(code==104.||code==94.){
        dist=l+.21*max(0.,q.x-3.*abs(q.y));col=palette(.23+.6*h+.23*q.x);
      }else if(code==133.||code==118.||code==137.)dist=max(abs(q.x),abs(bend));
      else if(code==144.||code==117.)dist=abs(bend)*2.1+q.x*q.x;
      else col=mix(col,tip,.55*edge(.06,abs(bend)));
      alpha*=edge(.93,dist);
    `,8)}else if(e==="motes"||e==="fireflies"||e==="stars"){let E=e==="fireflies",oe=e==="stars",X=`
      r=fract(a+t*(.16+.14*e));
      vec2 orbit=polar(c*tau+t*(.51+.7*b));
      p.xz=orbit*(.5+2.35*d)+wind*.17*(r-.5)+polar(r*11.+b*tau)*.3*turb;
      p.y=.17+r*(2.49+2.2*f);
      if(code==150.){p.xz=polar(b*tau)*c*2.9;p.y=4.*a;r=a;}
      if(code==90.||code==950.)p.y=4.86-p.y;
      if(code==994.){p.xz*=.17;p.y*=.56;}
      h=.31+.55*e;
      alpha=fade(r)*(.69+.31*sin(c*tau+t*(2.7+3.*e)));
    `;E?(S(a===112?29:82,X+`
        p.y=.62+2.5*d+.46*sin(t*1.92+a*tau);
        p.xz+=polar(5.*t+6.*e)*(.099+.21*turb);
        if(code==592.)p.xz=vec2((r-.5)*5.,.66*sin(r*7.)+.4*c);
        if(code==112.){angle=sin(a+t*3.)*.52;sz=vec2(.19*(.48+.52*abs(cos(12.*t+b*tau))),.16);}
        else sz=vec2(.09+.2*f);
      `,a===112?`
        float wing=length((abs(q)-vec2(.48,.37))*vec2(2.42,1.87));
        ${n?`
        wing+=.058*sin(24.*q.y)+.08*n2(q*19.);
        col*=.52+.19*cos(atan(abs(q.y),abs(q.x))*53.);
        `:""}
        float body=edge(.09,abs(q.x)+q.y*q.y*.21);
        col=mix(col,base,max(body,step(.74,wing)));
        col=mix(col,tip,edge(.16,length(abs(q)-vec2(.58,.55))));
        alpha*=sat(body+edge(.97,wing));
      `:`
        float g=max(0.,1.-l);
        col=mix(col,tip,smoothstep(.48,.88,g));
        ${n?`
        float flick=.71+.29*sin(time*5.27+k*61.);
        col=col*(1.+4.*exp(-l*23.))*flick;
        alpha*=edge(.056,l)+g*g*g*.37;
        `:"alpha*=edge(.17,l)+g*g*.91;"}
      `,9),a!==112&&S(28,X+`
          p.y=.62+2.5*d+.46*sin(t*1.92+a*tau);
          sz=vec2(.42+.35*f);alpha*=.18;
        `,k,6)):n?(S(oe?82:234,X+`
          angle=.23*cos(a*79.)+.072*sin(t*.4);
          sz=vec2(.066+d*d*d*.32)*(.25+.75*alpha);
          if(${oe?"false":"true"})sz*=.41;
          if(code==150.)angle=0.;
        `,`
          float center=exp(-31.*l);
          float diffraction=exp(-abs(q.y)*155.)*.49+exp(-abs(q.x)*127.)*.26;
          float n=pow(max(0.,1.-l),4.);
          col=mix(mid,tip,smoothstep(.03,.94,center))*(1.71+center*3.);
          alpha*=edge(.045,l)+n*.16+diffraction*sqrt(n);
        `,9),S(36,X+`
          angle=.2*t;sz=vec2(.45+b*.33);alpha*=.13;
        `,k,6)):(S(oe?78:184,X+(oe?`
        angle=.28*sin(t*2.+b*tau);sz=vec2(.16+.27*d*d)*(.33+.67*alpha);
      `:"sz=vec2(.037+.086*d*d);"),oe?u:b,8),oe||S(18,X+"sz=vec2(.14+.08*d);angle=.19*sin(t*1.34+c);",u,9))}else if(e==="waterfall"){let E=`
      float narrow=code==152.||code==175.||code==186.||code==187.||code==189.||code==190.||code==640.? .28:1.;
      float xx=(b-.5)*3.1;
      p.xz=vec2(xx*narrow,.45*(c-.5))+vec2(.05*sin(t*3.+xx*2.),.38*sqrt(r));
      p.y=.04+(1.-r)*4.68;
      p.xz+=wind*r*r*.053;
      if(code==155.&&r>.48)p.x+=sign(xx)*(r-.48)*.7;
    `;S(34,`
      r=v;
    `+E+`
      p.x+=w*(.094+.11*e)*narrow+.038*cos(7.*r+t*2.3+c*14.)*turb;
      sz=vec2(0.);h=.21+.41*a+.14*v;alpha=.84;
    `,`
      float n=n2(vec2(q.y*1.4+k*83.,r*3.15-time*3.74));
      col=palette(h+.26*(n-.5)+.22*smoothstep(.81,.99,abs(q.y)));
      alpha*=smoothstep(.0,.08,r);
    `,4,18),S(304,`
      r=fract(t*(1.08+.43*d)+a);
      r=r*(.34+.66*r);
    `+E+`
      angle=.04*wind.x*r;sz=vec2(.013+.026*d,.08+.56*e*r);
      h=.67+.33*f;alpha=fade(r)*.81;
    `,"alpha*=edge(.98,abs(q.x)+q.y*q.y);",6),S(58,`
      r=fract(a+t*(.53+.61*e));
      p.xz=vec2((c-.5)*3.,.34+(b-.5)*.8)+polar(d*tau)*.56*r+wind*.13*r;
      p.y=.07+.58*r;sz=vec2(.14+.36*r);h=.62+.35*f;alpha=fade(r)*.78;
    `,F,7),W(111)}else if(e==="fountain"){let E=`
      float azimuth=(code==171.?floor(b*8.)/8.:b)*tau;
      float height=code==171.?2.47:(2.64+1.91*c);
      float span=code==171.?2.05:.36+1.48*d;
      if(code==172.){height=.82;span=1.65;azimuth=.51;}
      if(code==956.){height+=.52*cos(3.*t+b);span=1.88;}
      p.y=.05+bell(r)*height;
      p.xz=polar(azimuth)*(r*span)+wind*.21*r*r;
      if(code==956.) p.xz+=polar(floor(e*5.)*tau/5.)*1.29;
      p.xz+=polar(e*tau+r*7.)*.044*turb;
    `;S(25,`
      r=v;
    `+E+`
      p.xz+=polar(azimuth+1.57)*w*(.03+.09*a)*(1.-v*.56);
      sz=vec2(0.);h=.36+.23*b+.19*sin(33.*v-14.*t);alpha=.72;
    `,z+"alpha*=1.-smoothstep(.61,.99,r);",4,38),S(231,`
      r=fract(a+t*(.64+.32*c));
    `+E+`
      p.xz+=polar(f*tau)*r*.35;
      vec2 motion=polar(azimuth)*span+wind*.42*r;
      vec3 velocity=mat3(modelViewMatrix)*vec3(motion.x,height*(4.-8.*r),motion.y);
      angle=-atan(velocity.x,velocity.y+.00001);
      sz=vec2(.025+.051*c,.034+.11*d*abs(2.*r-1.));h=.55+.4*f;alpha=fade(r);
    `,x,7),W(73)}else if(e==="wave")if([39,159,161,181,185,191,192].includes(a))S(34,`
        p=vec3((v-.5)*5.1,.12+.04*sin(v*13.-4.*t+2.*i),(i-.5)*2.33+.13*w);
        p.z+=.35*sin(5.*v+t*.45)+wind.y*.045*v;
        sz=vec2(0.);alpha=fade(v);h=.13+b*.36;
      `,`
        float n=n2(vec2(q.x*4.-time*2.1,k*81.+q.y*.5));
        col=palette(h+.19*n+.42*smoothstep(.72,.93,n));
      `,4,35),S(93,`
        r=fract(a+.86*t);p=vec3((r-.5)*5.1,.18+.06*sin(r*13.-4.*t+2.*c),(c-.5)*2.33);
        p.z+=.35*sin(5.*r+t*.45)+wind.y*.045*r;
        sz=vec2(.09+.21*d,.019+.04*b);flatOnGround=true;alpha=fade(r);h=.66+.28*e;
      `,"alpha*=edge(.88,l);",5);else{let oe=`
        float z=p.z;
        float water=1.+.11*sin(z*3.+t*3.)+.06*sin(z*7.-t*4.)*turb;
        float curl=smoothstep(.57,1.,u);
        p.x=(r-.5)*4.41-.94*sin(u*4.32)+.64*curl+.09*wind.x+.08*sin(z*5.+t*4.)*curl;
        p.y=.06+water*(1.-cos(u*3.87))*1.42-.59*curl*curl;
      `;S(16,`
        r=fract(t*.47);
        float u=v;
        p.z=(i-.5)*4.76+w*.17;
      `+oe+`
        sz=vec2(0.);h=.14+.46*v+.12*a;alpha=fade(r)*.89;
      `,`
        float u=.5+.5*q.x;
        float n=n2(vec2(q.x*5.-3.*time,k*10.+q.y*.6));
        float vein=q.y+.17*sin(11.*u+4.*time+k*9.)+.36*(n-.5);
        float glint=edge(.062,abs(vein-.32))+.55*edge(.046,abs(vein+.48));
        float crest=smoothstep(.66,.93,u+.27*(n-.5));
        float flecks=edge(.19,length(vec2(fract(u*12.-1.8*time)-.5,vein-.35)));
        col=palette(h*.7+.21*n+.16*glint+.42*crest)+tip*flecks*crest;
        alpha*=smoothstep(0.,.09,u);
      `,5,39),h||S(56,`
        r=fract(t*.47);
        float u=.72+.22*c;
        p.z=(i-.5)*4.77;
      `+oe+`
        p.y+=.14+.09*sin(8.*t+14.*i);
        sz=vec2(.14+.21*e,.11+.15*b);
        angle=.36*sin(3.*t+i*6.);alpha=fade(r)*.78;
      `,F,6),S(191,`
        r=fract(t*.47);
        float u=.69+.19*f;
        p.z=(c-.5)*4.84;
      `+oe+`
        float v2=fract(a+1.65*t);
        float height=.26+.76*e;
        p.x+=v2*(1.15+d);p.y+=bell(v2)*height-v2*v2*2.08;
        p.xz+=wind*.18*v2*v2;
        vec3 velocity=mat3(modelViewMatrix)*vec3(1.15+d,height*(4.-8.*v2)-4.16*v2,.0);
        angle=-atan(velocity.x,velocity.y+.00001);
        sz=vec2(.017+.071*b*b,.026+.145*b*abs(2.*v2-1.));alpha=fade(v2)*fade(r);h=.62+.38*f;
      `,x,7)}else if(e==="flame"){let E=[233,405,420].includes(a),oe=a===205;S(1,`
      flatOnGround=true;p.y=.049;
      sz=vec2(code==205.?.84:2.08)*(1.+.037*sin(t*11.));h=.51;
      if(code==405.||code==420.||code==233.)p.x=-1.52;
    `,k,2,1,!0);let X=`
      p.xz=polar(tau*c)*(.79-.59*r)*e+wind*.29*r*r;
      p.xz+=polar(2.6*t+a*tau+6.*r)*(.03+.19*r)*turb;
      p.y=.11+r*(1.85+1.93*b);
      float span=(1.-r*.78)*(.33+.47*d);
      angle=atan(-.21*wind.x*r+.19*sin(4.*r+t*3.+e*13.),1.);
      if(code==205.||code==201.){p.xz*=.38;span*=.59;p.y*=.77;}
      if(code==435.)p.x+=sign(f-.5)*.81;
      if(code==233.||code==405.||code==420.){
        p=vec3(r*4.58-2.2,1.43+p.x*(.21+1.45*r),p.z);
        angle-=1.571;span*=.67+1.18*r;
      }
      sz=vec2(span,span*1.98);
    `;S(oe?10:29,`
      r=fract(a+t*(.74+.48*b));
    `+X+`
      alpha=fade(r)*.89;
    `,`
      float y=.5+.5*q.y;
      vec2 xy=vec2(q.x*1.84+k*61.,y*3.48-2.7*time);
      float n=.66*n2(xy)+.34*n2(xy*2.35+time*.33)-.5;
      float swish=.14*sin(6.*y+time*4.9+k*7.)*y;
      float width=abs(q.x+swish)+.11*y;
      float d=width+.82*q.y*q.y+.37*y+n*.52;
      float heat=sat(1.-.7*d-.5*r);
      if(mode==2.)heat=floor(heat*4.)*.33;
      col=code==424.?palette(1.-heat):palette(heat);
      alpha*=mode==0.?sat((1.-d)*1.62):edge(.92,d);
    `,6),S(oe?6:15,`
      r=fract(a+t*(.85+.22*b));
    `+X+`
      p.y*=.71;p.z+=.13;sz*=.69;alpha=fade(r);
    `,`
      float x=q.x+.21*sin(time*6.+q.y*4.+k*23.);
      float dist=abs(x)*1.13+q.y*q.y*.83+.34*q.y;
      col=palette(.93-.36*r-.17*dist);
      alpha*=mode==0.?sat(1.-dist):edge(.69,dist);
    `,7),!d&&!E&&!oe&&U(51)}else if(e==="sparks")d||a===13||a===99||a===130||a===239||a===449||a===547?U(d?183:225):(S(220,`
        r=fract(a+t*(.84+.52*e));
        vec2 direction=polar(b*tau);
        float speed=1.38+1.69*d, elevation=1.4+1.6*c;
        p.xz=direction*r*speed+wind*.15*r*r;
        p.y=1.14*(1.-r)+bell(r)*elevation;
        if(code==37.||code==289.){p.y*=.46;p.x+=1.36*r;}
        vec3 dir=mat3(modelViewMatrix)*vec3(direction.x*speed,elevation*(4.-8.*r)-1.14,direction.y*speed);
        angle=-atan(dir.x,dir.y);
        sz=vec2(.047+.038*f,.09+.052*length(dir.xy))*(1.-r*.68);
        h=.53+.42*b;alpha=fade(r);
      `,b,9),S(1,`
        p.y=code==37.||code==289.?.53:1.13;
        sz=vec2(1.05,.92)*(.89+.099*cos(21.*t));h=.72;
      `,k,8,1,!0));else if(e==="burst"){let E=`
      float pulse=fract(.67*t);
      float stepId=code==418.?floor(c*3.):0.;
      r=fract(pulse-.15*stepId-.084*b);
      float reach=1.-pow(1.-r,3.);
      vec2 dir=polar(a*tau);
      float height=1.36;
      float speed=1.13+1.83*d;
      p.xz=dir*speed*reach+wind*.23*r*r;
      if(code==418.)p.x+=1.76*(stepId-1.);
      p.y=height*(1.-r)+bell(r)*(.22+2.54*e);
      alpha=fade(r);
    `;S(178,E+`
      vec3 velocity=mat3(modelViewMatrix)*vec3(dir.x*speed,2.4*e-.42-r*1.43,dir.y*speed);
      angle=-atan(velocity.x,velocity.y);
      sz=vec2(.063+.084*b,.17+(1.-r)*.83*f)*(1.-.63*r);
      h=.78-.43*r+.25*d;
    `,`
      float dist=abs(q.x)+abs(q.y)*.86;
      col=mix(col,tip,edge(.34,dist));
      alpha*=edge(.81,dist);
    `,8),S(26,E+`
      p.xz*=.59;p.y*=.88;sz=vec2(.29+.74*r);angle=a*tau+t;
      alpha*=1.-r;h=.81-.67*r;
    `,O,5),S(1,`
      r=fract(.67*t);p.y=1.37;sz=vec2(.36+2.6*pow(r,.43));
      h=.88;alpha=max(0.,1.-1.4*r);angle=r*1.4;
    `,u,10,1,!0)}else e==="shards"&&(S(94,`
      r=fract(.64*t-.14*b);
      float az=tau*a, width=.042+.138*d*d, height=width*(1.38+1.28*f);
      ${n?"width*=.24+.78*f*f;height*=.39+.81*e*e;":""}
      vec2 dir=polar(az);
      float fall=min(r/.78,1.);
      p.xz=dir*(.26+2.41*c)*pow(r,.71)+wind*.12*r*r;
      p.y=1.2*(1.-fall)+bell(fall)*(.48+2.34*e)+.11;
      if(r>.78)p.y+=bell((r-.78)/.22)*.39*e;
      if(code==120.||code==584.||code==643.){
        r=fract(a+t*.19);
        p.xz=polar(t*1.27+tau*d)*(.33+1.69*b)+wind*.1*r;
        p.y=.28+4.18*r;
      }
      if(code==635.||code==452.||code==391.){
        height*=1.71;
        p.x=(r-.5)*5.7;p.y=1.61+(e-.5)*2.8*r;
      }
      float phi=v*tau+r*7.+c*tau;
      vec3 point=vec3(cos(phi)*width,0.,sin(phi)*width);
      if(w>0.)point=vec3(0.,height,0.);
      point.xy=spin(r*8.+az)*point.xy;
      point.yz=spin(4.*r+d*tau)*point.yz;
      p+=point;h=.24+.39*b+.2*cos(phi)+.1*w;sz=vec2(0.);
      alpha=fade(r);
    `,`
      ${n?`
      vec3 norm=normalize(cross(dFdx(vec3(q,h)),dFdy(vec3(q,h)))+vec3(.00001));
      float noise=n2(q*28.+k*79.);
      float streak=abs(sin(h*17.+time*2.41));
      float edgeF=pow(streak,34.)*pow(abs(norm.z),6.);
      col=palette(.23+.56*h)*(.16+.48*noise+.23*abs(norm.y))+tip*(.08+edgeF*1.54);
      `:"col=palette(h+.18*step(.5,q.y));"}
      if(code==219.)col=.53+.47*cos(k*tau+vec3(0.,2.1,4.2));
    `,7,5),S(72,`
      r=fract(.64*t-.12*b);
      p.xz=polar(tau*a)*(1.+1.86*e)*r+wind*.11*r;
      p.y=1.17*(1.-r)+bell(r)*(.13+1.97*c);
      sz=vec2(.023+.05*b);h=.73+.26*f;alpha=fade(r);angle=a*tau+6.*r;
    `,"alpha*=edge(.91,abs(q.x)+abs(q.y));",8));return(E,oe=0,X=0)=>{G.time.value=E,G.wind.value.set(oe,X)}}import*as Fe from"three";var hn=`
  float light,unused;
  float u=uv.x;
  vec4 crossPoint=evaluatePath(tm,u,light);
  vec3 start=evaluatePath(tm,max(0.,u-.0017),unused).xyz;
  vec3 endPoint=evaluatePath(tm,min(1.,u+.0017),unused).xyz;
  vec3 tangent=normalize(endPoint-start+vec3(.000001));
  vec3 lift=vec3(-sin(strand.x),cos(strand.x),.0);
  if(loopArc>.5)lift=vec3(0.,1.,0.);
  if(crescent>.5||whip>.5||storm>.5||thrust>.5)lift=vec3(0.,.0,1.);
  vec3 across=normalize(cross(tangent,lift)+vec3(.000001));
  vec3 lateral=normalize(cross(across,tangent)+vec3(.000001));
  float twist=.27*cos(tm*3.1+strand.w*3.+4.*u)+.17*strand.w;
  vec2 bevel=vec2(cos(twist),sin(twist));
  vec3 n=bevel.x*across+bevel.y*lateral;
  vec3 b=bevel.x*lateral-bevel.y*across;
  float theta=TAU_*uv.y;
  vec2 section=vec2(cos(theta),sin(theta));
  float radius=crossPoint.w*(.79+.31*sin(u*PI_));
  float torque=.24+.37*pow(max(0.,sin(u*PI_)),.71);
  float blade=section.x-.53+.11*sin(tm*3.1+23.*u)*turb;
  float spine=section.y*torque*(1.-.52*abs(section.x));
  vec3 position3=crossPoint.xyz+radius*(n*blade+b*spine);
  mv=modelViewMatrix*vec4(position3,1.);
  vn=normalMatrix*normalize(n*section.x*torque+b*section.y);
  vp=vec3(section,strand.w);
  vis=light;
`,mn=`
  float u=uv0.x;
  float phase=variation+.76*vp.z;
  float w=vp.x;
  float flow=mist(vec2(u*7.7-tm*1.72,phase+2.7*w));
  float ridges=mist(vec2(u*12.61-tm*3.87,phase+13.69*w+flow));
  float along=sin(3.14159265*u);
  float scallop=(flow-.49)*.54+(ridges-.47)*.34;
  float width=clamp(.65*fwidth(w),.016,.53);
  float weld=abs(w+.48+.6*scallop);
  float hair=exp(-weld/(.022+width))*(.053/(.053+width));
  float streak=abs(w-.051+.43*scallop);
  hair+=.79*exp(-streak/(.019+width))*(.036/(.036+width));
  float edge=smoothstep(.72,.989,w);
  float erosion=smoothstep(-1.,-.39,w+scallop);
  float facing=clamp(abs(dot(normalize(vn),normalize(ve))),0.,1.);
  float fresnel=pow(1.-facing,2.4);
  float locus=exp(-20.*abs(u-.231-.069*sin(3.*tm)));
  float spectral=.6*pow(max(0.,w),6.)+.49*hair+.13*locus;
  vec3 shade=mix(c0*.19,c1,.21+.17*flow);
  col=mix(shade,mix(c1,c2,.68),clamp(.22*fresnel+.25*ridges+spectral,0.,1.));
  col+=c2*(hair*.73+edge*(.47+.71*flow)+.39*fresnel);
  col*=.67+.55*flow;
  a=(.31+.47*flow+.33*hair)*erosion*smoothstep(.025,.31,along);
  a*=.34+.87*pow(max(0.,u),.23);
  if(mode>.65){
    a*=.66;
    col=floor(col*5.+.41)*.2;
  }
`;import*as Va from"three";var l1=`
  attribute vec4 strand,loomId;
  const float PI_ = 3.14159265359;
  const float TAU_ = 6.28318530718;
  float unit(float x){return clamp(x,0.,1.);}
  float bell(float v){return max(0.,sin(PI_*unit(v)));}
  float fade(float t,float t0,float t1,float t2,float t3){
    return smoothstep(t0,t1,t)*(1.-smoothstep(t2,t3,t));
  }
`,c1=`
  float light,unused;
  vec4 v=evaluatePath(tm,uv.x,light);
  float stepX=uv.x<.998?.001:-.001;
  vec3 dir=evaluatePath(tm,uv.x+stepX,unused).xyz-v.xyz;
  vec3 forward=mat3(modelViewMatrix)*dir*sign(stepX);
  mv=modelViewMatrix*vec4(v.xyz,1.);
  // Perspective differential, including the z component of the stroke.
  vec2 slope=forward.xy+forward.z*mv.xy/max(.025,-mv.z);
  vec2 side=vec2(-slope.y,slope.x)/max(.000001,length(slope));
  mv.xy+=side*(2.*uv.y-1.)*v.w*length(modelViewMatrix[0].xyz);
  vis=light;
  vp=vec3(strand.xy,strand.w);
`,f1=`
  attribute vec4 grain;
  uniform float wakeAge,wakeSpeed;
`,p1=`
  float age=fract(grain.z+tm/(wakeAge*(.64+.82*grain.x)));
  float seconds=age*wakeAge*(.64+.82*grain.x);
  float light;
  vec4 src=evaluatePath(tm-seconds,.025+.92*grain.w,light);
  float angle=TAU_*grain.y;
  vec3 dir=vec3(cos(angle),1.85*(grain.x-.39),sin(angle));
  float power=wakeSpeed*(.21+1.79*grain.w);
  vec3 kick=power*dir;
  vec3 buoyancy=vec3(.11*wind.x,-.77*power,.11*wind.y);
  vec3 loc=src.xyz+dir*src.w*(grain.z-.21)+seconds*(kick+buoyancy*seconds);
  vec3 speed=mat3(modelViewMatrix)*(kick+2.*buoyancy*seconds);
  vec2 axis=speed.xy/max(.0001,length(speed.xy));
  float width=(.016+.043*grain.x*grain.x)*(.73+.38*grain.y);
  float height=width*(1.1+min(5.,1.24*length(speed.xy)));
  mv=modelViewMatrix*vec4(loc,1.);
  mv.xy+=(vec2(-axis.y,axis.x)*width*position.x+axis*height*position.y)*2.*length(modelViewMatrix[0].xyz);
  vis=light*fade(age,.0,.051,.23,1.)*smoothstep(.0,.11,loc.y+1.9);
  vp=grain.xyz;
`,d1=`
  float d=length(vec2(p.x*1.65,p.y));
  float radius=.17+.12*mode;
  float heart=1.-smoothstep(radius-.13,radius+.07+fwidth(d)*.48,d);
  float blush=exp(-5.*d*d);
  a=(.82*heart+.9*blush)*(1.-smoothstep(.67,.98,r))*(.62+.38*sin(vp.z*178.+tm*5.));
  col=mix(c1,c2,sat(.23+vp.x*.39+heart*.65))*(1.62+heart*2.7);
`;function h1(s){return`
    float t=uv0.x;
    float shift=variation+vp.x*2.87;
    vec2 adv=vec2(t*6.28-tm*2.1+shift,p.y*1.62);
    float sweep=mist(adv*.73+vec2(.24*tm,4.));
    float flow=mist(adv*vec2(1.7,4.2)+vec2(-tm,.94*sweep));
    float ripple=${s?"mist(adv*vec2(3.1,8.2)+vec2(-1.72*tm,2.1*flow))":"flow"};
    float q=.61*sweep+.29*flow+.1*ripple;
    float bend=(q-.5)*turb*.48;
    float w=p.y+bend;
    float d=abs(w+.08);
    float aa=clamp(.65*fwidth(w),.011,.38);
    float hot=exp(-d*d/(.014+.039*aa));
    float blade=ink(w-.065,.019+.65*aa);
    float thread=ink(w+.38+.12*(sweep-.5),.011+.24*aa);
    float wisp=ink(w-.38+.21*(flow-.5),.013+.31*aa);
    float fibers=exp(-abs(ripple-.52)*22.)*smoothstep(.19,.62,flow);
    float envelope=1.-smoothstep(.49,1.,abs(p.y));
    float veil=exp(-3.3*w*w)*(.21+.76*flow+.34*ripple);
    float luminous=.76*hot+.74*blade+.47*thread+.27*wisp+.57*fibers*veil;
    float scatter=.69*veil+1.1*luminous;
    float along=.7+.51*sweep+.27*sin(t*21.-tm*5.1+shift);
    float cutout=mix(1.,smoothstep(.16,.71,flow+.26*hot+.19*ripple),.7);
    float edgeLight=clamp(luminous+.41*veil,0.,1.);
    vec3 dye=mix(c0*.42,c1,.14+.77*edgeLight);
    vec3 tip=mix(c2,vec3(1.),.24*smoothstep(1.13,1.9,luminous));
    col=mix(dye,tip,smoothstep(.35,1.47,luminous))*(.49+1.55*luminous);
    a=scatter*envelope*along*cutout;
    float cell=smoothstep(.41-aa,.49+aa,scatter);
    float line=smoothstep(1.23-aa,1.31+aa,scatter);
    col=mix(col,mix(c1,c2,line+.12*hot)*1.21,.87*mode);
    a=mix(a,(cell*.76+line*.33)*envelope,.84*mode);
  `}function un({draw:s,recipe:t,hash:e,detail:a,root:o}){let{density:l=1,mod:f=!1,lod:p=0}=t;return({parent:c=o,count:d,path:n,data:h,specs:w={},knots:G=70,spray:M=300,age:v=.53,speed:T=1.38,order:m=4,solids:A=0})=>{let S=Object.fromEntries(Object.entries(w).map(([z,O])=>[z,{value:O}])),k=Object.keys(w).map(z=>"uniform float "+z+";").join(`
`)+l1+n,u=Array.from({length:d},(z,O)=>h(O)),x=(z,O,ie,ae=1)=>{let N=new Va.InstancedBufferGeometry().copy(new Va.PlaneGeometry(1,1,O,ae));N.instanceCount=z;let W=new Float32Array(4*z),U=new Float32Array(4*z),E=ie&&new Float32Array(4*z);for(let oe=0;oe<z;oe++){let X=u[oe%d];if(W.set(X.slice(0,4),4*oe),X.length>4&&U.set(X.slice(4),4*oe),ie)for(let R=0;R<4;R++)E[oe*4+R]=e(9019+4*oe+R)}return N.setAttribute("strand",new Va.InstancedBufferAttribute(W,4)),u[0].length>4&&N.setAttribute("loomId",new Va.InstancedBufferAttribute(U,4)),ie&&N.setAttribute("grain",new Va.InstancedBufferAttribute(E,4)),N},b=Math.max(14,Math.round(G*(a?p===0?1:.79:p===3?.34:.53)));if(A>0&&!f){let z=x(A,b,!1,a?14:7),O=s(z,mn,c,m-1,hn,k,S);O.frustumCulled=!1,O.name="Edge \xB7 profiled wake"}let F=s(x(d,b,!1),h1(a),c,m,c1,k,S);if(F.frustumCulled=!1,F.name="Strands",!f&&M&&p!==3){let z=Math.max(18,Math.round(M*l*(a?1:.52))),O=s(x(z,1,!0),d1,c,m+2,p1,k+f1,{...S,wakeAge:{value:v},wakeSpeed:{value:T}});O.material.blending=Va.AdditiveBlending,O.frustumCulled=!1,O.name="Wake"}return F}}var vn=`
  vec4 evaluatePath(float t,float u,out float light) {
    float q=t/period;
    float phase=q-strand.y+.271;
    if(looping>.5)phase=fract(phase);
    float v=strand.z;
    float history=unit(u*(.97+.16*strand.w)+.024*v);
    float sweep=smoothstep(.0,.56,phase);
    float retention=fade(phase,.035,.23,.54,1.08);
    float cut=(-.82+sweep*1.68-history*.91)*PI_;
    float side=sin(v*4.8+.088)*.11*v;
    float orbit=2.58+side-.088*v;
    float offset=sin(u*PI_)*(.074+.036*v);
    float along=sin(cut)*orbit;
    float z=cos(cut)*orbit;
    float raise=side+heightStep*strand.x;
    float angle=strand.x;
    if(thrust>.5){
      along=6.28*(sweep-.5)-u*2.83;
      raise+=.09*sin(u*6.);
      z=.49*sin(t*5.+u);
    }
    if(whip>.5){
      along=(sweep-.49)*2.1+2.67-5.73*u;
      z=.67*sin(u*10.-t*5.);
      raise+=1.17*sin(u*8.15-t*6.6)*sin(2.84*u);
    }
    if(storm>.5){
      along=(sweep-.49)*3.3+2.9-5.8*u;
      z=1.2+1.6*strand.w+sin(u*PI_)*.55;
      raise+=sin(angle*22.)*.93;
    }
    // A convex wave front receding in depth after the primary cut.
    if(crescent>.5){
      float a=(.5-u)*2.73;
      along=sin(a)*2.36;
      raise+=cos(a)*2.53-1.6;
      z=3.-5.4*smoothstep(.32,1.,phase);
    }
    if(claws>.5)raise+=(loomId.x-1.)*.47;
    float x=along*cos(angle)-raise*sin(angle);
    float y=along*sin(angle)+raise*cos(angle);
    if(loopArc>.5){
      x=along;
      y=.27*sin(cut*2.)+side;
    }
    float soften=history*history;
    vec3 loc=vec3(x,y,z);
    loc.y+=offset*sin(6.7*u+v*1.77+t*7.)+.06*wind.y*soften;
    loc.xz+=.066*wind*soften;
    float dilation=unit(sin(PI_*u));
    float size=v<.5?.6:(.056+.029*strand.w);
    float d=size*thickness*pow(dilation,.67)*(.53+.81*retention);
    float develop=smoothstep(.04,.19,phase-u*.087);
    float pulse=exp(-abs((phase-.36)-u*.25)*8.);
    light=(v<.5?1.:.63)*retention*develop*(.83+.31*pulse);
    return vec4(loc,d);
  }
`,gn=`
  vec4 evaluatePath(float t,float u,out float light){
    float p=t/period;
    float clock=p+.47+strand.x;
    if(recycle>.5)clock=fract(clock);
    else if(rebound>.5){
      clock=p<.19666667?p/.59:p<.86333333?.33333333+(p-.19666667)*.5:.66666667+(p-.86333333)/.41;
    }else{
      float r=unit(p/contact);
      clock=(r*.82+.18*r*r)*distanceAtHit+max(p-contact,0.)*1.3;
    }
    float f=clock-u*tailLife;
    float h=sin(PI_*f)*strand.y;
    if(rebound>.5)h=abs(sin(1.5*TAU_*f))*(2.99-.89*f)-.9;
    vec3 pos=vec3((f-.5)*6.92,1.31+strand.z+h+.018*wind.x*f,.41*sin(TAU_*f)+wind.y*f*.11+strand.z*.55);
    if(gravity>.5)pos=vec3(strand.z+(f-.9)*lean+wind.x*f*.091,
      strand.y*(1.-f),wind.y*f*.105+strand.w);
    if(circle>.5)pos=vec3(strand.z,strand.y*(1.-f),strand.w);
    float braid=loomId.x;
    float w=loomId.y;
    if(shaft>.5 && gravity<.5){
      // An arrow's laminar core follows its shaft. Turbulence develops
      // behind the nock, leaving the fletching and engraved tip readable.
      float tip=sin(PI_*clock)*strand.y;
      float slope=PI_*cos(PI_*clock)*strand.y;
      float taper=1.-smoothstep(.19,.42,u*tailLife);
      pos.y=mix(pos.y,1.31+strand.z+tip+(f-clock)*slope+.018*wind.x*clock,taper);
      pos.z=mix(pos.z,.41*sin(TAU_*clock)+(f-clock)*.41*TAU_*cos(TAU_*clock)+wind.y*clock*.11+strand.z*.55,taper);
    }
    float phi=6.28*loomId.z+t*5.-u*10.+sin(3.8*u+w*8.+t);
    float twist=braid<.5?0.:tipSize*(.27+.54*w)*bell(u)*(.58+.33*sin(8.*u+3.*t+w));
    if(shaft>.5)twist*=.027+.53*smoothstep(.22,.39,clock-f);
    pos+=vec3(gravity,1.-gravity,0.)*twist*sin(phi)+vec3(0.,0.,twist*cos(phi));
    pos.xz+=.057*wind*u*u;
    float width=tipSize*(braid<.5?bodyWidth:.066+.063*w)*(1.-u*.98);
    float shape=smoothstep(.0,.11,f)*(1.-smoothstep(.85,1.,f));
    if(recycle>.5)shape*=1.-smoothstep(.86,1.,clock);
    if(recycle<.5 && rebound<.5)shape*=1.-smoothstep(contact,contact+.31,p);
    if(recycle<.5)shape*=step(.0,p);
    light=shape*(braid<.5?.96:.61)*smoothstep(.0,.06,u);
    if(shaft>.5)light*=.11+.69*smoothstep(.19,.32,clock-f);

    return vec4(pos,width);
  }
`,xn=`
  vec4 evaluatePath(float t,float u,out float light){
    float speed=.61+strand.y*.43;
    float orbit=strand.x+t*speed*2.3+u*(8.1+strand.w);
    float k=1.37*bell(u)*arched;
    float amp=(strand.z<.5?.41:1.);
    float curl=turb*amp*(.4*sin(orbit)+.14*sin(orbit*2.+t));
    float path=reversePath>.5?1.-u:u;
    vec3 p=vec3((path-.5)*6.45,1.97+k+.56*sin(u*5.74+t*.73)+curl,
      cos(orbit)*.49*amp+.64*cos(PI_*u+t*.66));
    p.xz+=wind*(.11*u*u);
    if(grounded>.5){
      p=vec3(.69*cos(u*5.74+t*.39)+cos(orbit)*.49,
        .38+.24*sin(orbit),6.78*(u-.5)+wind.y*.09*u);
      p.x+=.029*wind.x*u;
    }
    float pulse=fract(t*speed*.89+strand.w*.5);
    float moving=exp(-abs(pulse-path)*14.);
    float glow=.52+.19*sin(8.*u-3.*t+strand.x)+.45*moving;
    if(looping<.5){
      float front=t/period;
      glow*=fade(front-u*.39,-.06,.08,.51,.73);
    }
    light=glow;
    return vec4(p,bell(u)*(strand.z<.5?.59:.08+.05*strand.y)*(.74+.71*moving));
  }
`;import*as xo from"three";function yn({recipe:s,draw:t,root:e,detail:a,hash:o,filaments:l}){let f=9+Math.round(Math.min(9,s.density*5)),p=a?3:2,c=new xo.InstancedBufferGeometry().copy(new xo.PlaneGeometry(1,1,a?24:12,a?6:3));c.instanceCount=f*2*p;let d=new Float32Array(c.instanceCount*4);for(let M=0;M<c.instanceCount;M++){let v=Math.floor(M/(f*2));d.set([Math.floor(M/f)%2===0?1:-1,M%f/(f-1),v,o(M%f+72*v)],4*M)}c.setAttribute("quill",new xo.InstancedBufferAttribute(d,4));let n=s.id===942?.61:1,h=s.id===942?.84:2.13,w=s.id===537?1:s.id===433||s.id===419?2:0,G=t(c,`
    float v=uv0.x;
    float w=abs(p.y);
    float side=p.y<0.?-1.:1.;
    float flow=v-.14*w+.03*vp.x;
    float fine=mist(vec2(flow*18.,w*.81+variation));
    float layer=mist(vec2(flow*8.-tm*1.72,p.y*1.46+tm*.22));
    float trunk=exp(-19.*w)*smoothstep(.0,.13,v);
    float veins=sin(173.*flow+fine*4.6);
    float barb=pow(.5+.5*veins,7.);
    float edge=.76+.12*layer+.059*(fine-.5)-.071*barb;
    float erosion=temper>.5?.14:.05;
    edge+=erosion*(layer-.51)*v*2.;
    float limit=max(.05,.5*fwidth(p.y));
    float feather=1.-smoothstep(edge-.09-limit,edge+limit,w);
    float fringe=exp(-18.*abs(w-edge));
    float sheen=pow(.5+.5*cos(flow*6.9-tm*3.2+vp.x*2.7),5.);
    float glow=trunk*.59+barb*.18+sheen*.18+fringe*.51;
    if(temper>1.5){
      glow+=.52*exp(-abs(layer-.57)*21.)*v;
    }else if(temper>.5){
      float spark=ink(p.y+.41*(fine-.5),.026);
      glow+=spark*.46;
    }
    float light=sat(.13+.48*v+.21*layer+.08*side+.14*vp.y);
    col=mix(c0*.31,c1,.21+.67*light)*(.34+.41*light);
    col=mix(col,c2,.48*smoothstep(.43,1.08,light));
    col+=c2*glow*(.68+.72*v);
    a=feather*(.53+.31*layer+.16*sheen)+.31*glow;
    a*=smoothstep(.0,.057,v)*(1.-smoothstep(.87,1.,w));
  `,e,4,`
    float s=quill.y;
    float row=quill.z;
    float v=uv.x;
    float skew=uv.y*2.-1.;
    float spread=1.-row*.27;
    float pulse=sin(tm*2.28-.83*s);
    float rise=s+.08*quill.w;
    float beat=pulse*(.24+.19*s);
    vec3 shaft=vec3(.11+1.92*s,1.47*s+.61*sin(s*3.14),.22*row);
    vec3 tip=vec3(1.+2.07*s+.74*sin(s*2.24),-1.46+3.41*pow(s,1.59)+.22*quill.w,.15*row-.42*s);
    vec3 slope=(tip-shaft)*spread;
    float arch=(.17+.16*s)*spread;
    vec3 loc=shaft+slope*v;
    loc.y+=arch*sin(3.14159*v)+.21*row;
    float along=.24+.91*s+.16*v;
    loc.y+=beat*along;
    float width=(.164+.126*s)*pow(max(0.,sin(v*3.14159)),.64)*spread;
    vec2 side=normalize(vec2(-slope.y-3.14159*arch*cos(v*3.14159),slope.x));
    loc.xy+=side*skew*width;
    loc.z+=width*(.69-.59*abs(skew))+.031*sin(v*9.+tm*4.+quill.w);
    loc.z+=.47*sin(2.28*tm-1.57*s-.67*v)*along;
    loc.x*=quill.x;
    loc*=wingSpan;
    loc.y+=axisY;
    loc.xz+=.061*wind*v*v*wingSpan;
    vp=vec3(s,row,quill.w);
    mv=modelViewMatrix*vec4(loc,1.);
  `,"attribute vec4 quill; uniform float wingSpan,axisY;",{wingSpan:{value:n},axisY:{value:h},temper:{value:w}});G.frustumCulled=!1,l({parent:e,count:a?16:8,knots:56,age:.89,speed:.58,spray:440,path:`
      vec4 evaluatePath(float t,float v,out float light) {
        float s=strand.y;
        float h=bell(v);
        float beat=sin(t*2.28-.83*v)*(.12+.36*v);
        float span=.02+v*(2.61+.84*s);
        float y=1.57*h+v*(2.17*s-.11)+beat+.12*strand.z;
        float z=.51*sin(t*2.28-1.57*v)+.23*s+.41;
        vec3 p=vec3(strand.x*span,y,z)*wingSpan;
        p.y+=axisY;
        p.xz+=.051*wind*v*v;
        light=.25+.36*strand.w;
        return vec4(p,wingSpan*(.034+.044*s)*h);
      }
    `,specs:{wingSpan:n,axisY:h},data:M=>[M%2===0?1:-1,o(Math.floor(M/2)+61),o(M+8),o(M+51)],order:5})}import*as va from"three";var m1=`
  vec4 evaluatePath(float t,float v,out float light) {
    float q=t/period;
    if(looping>.5)q=fract(q);
    float feed=smoothstep(.03,contact,q);
    float pulse=smoothstep(contact-.18,contact,q);
    float fall=1.-smoothstep(contact,contact+.13,q);
    float jitter=strand.w-.5;
    float phase=fract(strand.z+t*(.214+.36*strand.y));
    float orbit=2.23*phase+strand.x+1.91*t;
    float r=(.57+.77*strand.y+.61*feed+v*(.69+.58*strand.w))*(1.-.84*pulse);
    r+=.051*sin(t*4.2+strand.x+v*5.)*turb;
    float az=orbit-(1.4+2.7*strand.z)*v;
    float tilt=-.26+.65*jitter+.14*sin(t+strand.x);
    vec3 loc=vec3(cos(az)*r,sin(az)*r*sin(tilt),sin(az)*r*cos(tilt));
    loc.y+=.21*jitter+v*.11*sin(az*3.+t);
    loc.xz+=.033*wind*v*v;
    float w=(.051+.18*pow(strand.w,3.))*pow(bell(v),.62);
    float build=.45+.55*feed;
    light=(.37+.39*strand.w)*build*fall*bell(phase)*smoothstep(.0,.11,q);
    return vec4(loc,w*build);
  }
`,u1=`
  vec4 evaluatePath(float t,float v,out float light) {
    float q=t/period;
    if(looping>.5)q=fract(q);
    float age=inward>.5?unit((contact-q)/contact):unit((q-contact)/(1.-contact));
    float shell=unit(age*(1.51+.46*strand.w)-v*.47);
    float distanceFromCore=(2.6+1.54*strand.z)*sqrt(shell);
    float azimuth=strand.x+v*(.49*strand.w-.21)*(inward>.5?2.36:.77);
    float altitude=.91*(strand.y-.43)+.83*strand.w-.39;
    float extent=cos(altitude)*distanceFromCore;
    float y=sin(altitude)*distanceFromCore;
    vec3 loc=vec3(cos(azimuth)*extent,y,sin(azimuth)*extent);
    loc.xz+=wind*(.11*age*age);
    loc.y-=.53*age*age;
    float w=(.037+.147*strand.w*strand.w)*pow(bell(v),.63);
    light=fade(shell,.0,.064,.54,1.)*fade(age,.0,.064,.64,1.)*(.46+.47*strand.z)*step(0.,q);
    return vec4(loc,w);
  }
`,bn=`
  float phase=progress;
  float angle=atan(p.y,p.x+.00001);
  vec2 dir=vec2(cos(angle),sin(angle));
  float eddy=mist(dir*6.37+vec2(tm*.57,variation));
  float cloud=mist(p*7.31+eddy*2.7+phase*.64);
  float foam=mist(p*19.+cloud*2.38+variation+phase*.43);
  float front=.87*sqrt(phase);
  float ring=r-front+(eddy-.53)*.162+(cloud-.51)*.12+(foam-.51)*.074;
  float hot=exp(-abs(ring)*28.);
  float light=ink(ring,.006+.006*cloud);
  float ejecta=mist(dir*39.+vec2(1.6*cloud,r*2.-phase*2.1));
  float shaft=smoothstep(.56,.92,ejecta)*(1.-smoothstep(-.28,.51,ring));
  float dust=exp(-abs(ring)*5.)*cloud*(.39+foam);
  float phaseOut=pow(1.-phase,.59)*(1.-smoothstep(.74,.97,r));
  float central=exp(-r*5.)*pow(1.-phase,3.)*3.3;
  float power=.67*hot+.43*shaft+.26*eddy+central+.46*light;
  a=(.39*dust+hot*cloud+.67*shaft+central+.43*light)*phaseOut;
  col=mix(c0*.33,c1,smoothstep(.14,.66,power));
  col=mix(col,c2,smoothstep(.41,1.3,power))*(.36+1.57*power);
`;function v1(s){return`
    // The local view ray traverses a sphere; thickness controls both
    // absorption and the depth of its turbulent shell. The camera may
    // freely orbit or turn off the cinematic framing.
    vec3 start=normalize(vp);
    vec3 dir=-normalize(vn);
    vec3 eyeRay=normalize(ve);
    float depth=max(.0,dot(-dir,eyeRay));
    vec3 ray=normalize(eyeRay*mat3(viewMatrix));
    float span=2.*depth;
    float absorb=1.,ion=0.,gas=0.;
    const int count=${s};
    for(int j=0;j<count;j++){
      float stepDepth=(float(j)+.5)/float(count);
      vec3 loc=start-ray*span*stepDepth;
      vec2 uv=loc.xy+loc.z*vec2(.55,-.84);
      float d=length(loc);
      vec2 g=rot(1.32*d+.19*tm)*uv;
      float pressure=mist(g*2.6+vec2(variation+tm*.45,loc.z));
      float eddy=mist(g*6.81+pressure*2.04+tm*.14);
      float zone=(d-.52)+(pressure-.51)*.46+(eddy-.5)*.24;
      float warm=exp(-abs(zone)*11.);
      float conflagration=exp(-abs(eddy-.56)*24.)*smoothstep(.27,.73,pressure);
      float density=(warm*.73+conflagration*.69+.38*pressure)*span/float(count);
      gas+=absorb*density;
      ion+=absorb*density*(warm*.56+conflagration*.97+.23*eddy);
      absorb*=exp(-density*2.2);
    }
    float corona=exp(-abs(depth-.34)*7.);
    float hearth=pow(depth,18.)*(1.-reverseField);
    vec2 skin=rot(.36*tm)*start.xy+start.z*vec2(.73,.41);
    float plasmaFold=mist(skin*3.1+vec2(.39*tm,variation));
    float whirl=mist(skin*7.61+plasmaFold*2.83+tm*.24);
    float region=exp(-abs(whirl-.51)*21.)*plasmaFold;
    float heat=sat(gas*1.04+ion*1.06+corona*.32+hearth*.33+contactFlash*.44+region*.54);
    vec3 cloud=mix(c0*.29,c1,smoothstep(.13,.74,heat));
    cloud=mix(cloud,c2,smoothstep(.63,1.,heat));
    vec3 heart=mix(c0*.018,cloud,smoothstep(.13,.85,1.-depth));
    col=mix(cloud,heart,.96*reverseField)*(.24+1.02*heat+1.68*contactFlash+.36*region);
    a=sat(.09+gas*1.43+.4*corona+.71*hearth+.62*reverseField)*smoothstep(.01,.38,depth);
  `}function wn({recipe:s,draw:t,glint:e,child:a,pool:o,push:l,root:f,filaments:p,detail:c,opacity:d,hash:n}){let h=s.kind==="implosion",{density:w=1,duration:G=2.13,loop:M=!1}=s,v=h?.787:.8,T=a(),m=1.94;T.position.y=m;let A={contact:v,period:G,looping:+M,inward:+h},S=Math.max(9,Math.round((c?30:19)*w));p({parent:T,path:m1,count:S,knots:72,specs:A,spray:560,age:.43,speed:.82,data:ae=>[ae*2.399963,n(ae+57),n(ae+204),n(ae+31)]}),p({parent:T,path:u1,count:S*2,knots:33,specs:A,spray:590,age:.21,speed:2.76,data:ae=>[ae*2.399963,n(ae+78),n(ae+91),n(ae+130)]});let k={value:0},u={value:0},x=t(new va.PlaneGeometry(9.54,9.54),bn,T,3,`
    mv=modelViewMatrix*vec4(0.,0.,0.,1.);
    mv.xy+=position.xy*length(modelViewMatrix[0].xyz);
  `,"",{progress:k});x.material.blending=va.AdditiveBlending;let b=t(new va.PlaneGeometry(10.3,10.3),bn,f,1,"","",{progress:k});b.rotation.x=-Math.PI*.5,b.position.y=.069,b.material.blending=va.AdditiveBlending;let F=t(new va.SphereGeometry(1,c?68:32,c?39:18),v1(c?8:4),T,3,"","",{contactFlash:u,reverseField:{value:+h}});F.material.side=va.FrontSide;let z=e(T,0,0,.03,6.65,1.29),O=o(6.7,.044),ie=(ae,N,W)=>va.MathUtils.smoothstep(ae,N,W);l(ae=>{let N=M?ae/G%1:ae/G,W=va.MathUtils.clamp((N-v)/(1-v),0,1),U=ie(N,.03,.69),E=ie(N,v-.17,v),oe=1-ie(W,.16,.89),X=1-E*.89;k.value=h?Math.max(0,1-N/v):W;let R=E*oe,Z=Math.exp(-Math.abs(N-v)*36),D=.33+.85*U+.074*Math.sin(ae*7);F.scale.setScalar(Math.max(.01,D*X+Math.sqrt(W)*(h?.6:4.34))),d(F,(.41+.55*U)*oe*(1-.79*W)),u.value=Z,d(z,.13+.14*U+.79*Z+.26*R),d(O,.26+.36*U+.45*Z);let _=h?1-ie(N,v-.12,v):ie(N,v,v+.017);x.visible=b.visible=_>.006,d(x,_*.78),d(b,_*.59)})}import*as Ht from"three";function kn({id:s,draw:t,glint:e,pool:a,push:o,root:l,child:f,opacity:p,filaments:c,suspension:d,recipe:n}){let{sin:h,cos:w,PI:G}=Math,M=s===709,v=f(),T=f(v),m=t(new Ht.PlaneGeometry(5.42,5.42),`
    float az=atan(p.y,p.x+.00001);
    float phi=az/tau+.5;
    float parallax=.011*sin(az*7.+tm);
    float err=mist(vec2(az*3.-tm,r*13.)+variation);
    float slices=fract(phi*72.+.5)-.5;
    float dial=ink(r-.652,.007)+.83*ink(r-.691,.0024)+.47*ink(r-.619,.003);
    float engrave=ink(slices,.059)*smoothstep(.698,.71,r)*(1.-smoothstep(.74,.746,r));
    float lobe=fract(phi*12.+.5)-.5;
    float jewel=abs(lobe)*.32+abs(r-.725);
    float diamond=ink(jewel-.037,.004)+.81*(1.-smoothstep(.009,.013,jewel));
    float arch=length(vec2(lobe*.43,r-.545));
    float lattice=ink(arch-.132,.003)*smoothstep(.54,.65,r);
    float t=.5+.5*cos(phi*12.*tau);
    float flame=exp(-abs(lobe)*13.)*exp(-abs(r-.732)*(12.-4.*t));
    float shaft=ink(lobe*.3,.0028)*smoothstep(.73,.79,r)*(1.-smoothstep(.79,.871+.08*cos(4.*az),r));
    float dust=mist(vec2(az*16.,r*3.-tm*.44));
    float aura=exp(-abs(r-.662+parallax)*9.)*(.46+.47*err)*(.2+1.24*dust*dust);
    float pulse=pow(.5+.5*cos(az*3.-tm*2.7),15.);
    float planeLit=.28+.38*err+.71*pulse;
    float metal=.59*dial+.23*engrave+diamond*.58+.32*lattice+.21*shaft;
    float filigree=metal*(.69+.67*planeLit)+.18*flame;
    float thermal=filigree+.37*aura+.072*flame;
    col=mix(c0*.33,c1,.23+.61*sat(thermal));
    col=mix(col,c2,smoothstep(.22,.96,thermal))*(.42+.86*thermal);
    a=(.92*filigree+.45*aura+.29*flame)*(1.-smoothstep(.81,.985,r));
  `,T,4);m.material.blending=Ht.AdditiveBlending;let A=t(new Ht.PlaneGeometry(5.16,5.16),`
    float ang=atan(p.y,p.x+.00001);
    float petal=cos(ang*6.);
    float theta=cos(ang*3.+tm*.67);
    float sweep=smoothstep(-.26,.4,theta);
    float spine=ink(r-.901,.004)+.43*ink(r-.873,.0019);
    float scallop=ink(r-.864-.029*petal,.0032);
    float inner=ink(r-.531,.0033)+.58*ink(r-.502,.0019);
    float soft=exp(-abs(r-.897)*44.);
    float pin=abs(fract(ang/tau*18.+.5)-.5);
    float key=ink(abs(r-.531)+pin*.17-.027,.004);
    float halo=.38*exp(-abs(r-.548)*11.)*pow(.5+.5*petal,6.);
    float trace=spine+.35*scallop+.29*soft;
    float heat=trace*sweep+inner*(1.-sweep)+key+halo;
    col=mix(c1,c2,sat(heat+.17))*1.12;
    a=.69*heat*(1.-smoothstep(.922,.99,r));
  `,T,3);A.position.z=-.29,A.material.blending=Ht.AdditiveBlending;let S=M?14:12;c({parent:T,path:`
    vec4 evaluatePath(float t,float v,out float light){
      float a=strand.x+t*.56+(.74*v-.24);
      float crest=pow(bell(v),.7);
      float radius=(halo>.5?1.86:1.75)+.25*strand.z+.23*v;
      float elevation=halo>.5?.34*sin(3.*a+t*1.6)+.42*v:(.21+.53*strand.y)*crest*1.93;
      vec3 pos=vec3(radius*cos(a),radius*sin(a),elevation);
      if(halo<.5)pos.z+=.13*wind.y*v*v;
      float thickness=halo>.5?.032+.024*strand.z:.15;
      light=.53+.34*sin(t*2.4+strand.x*4.);
      return vec4(pos,thickness*crest);
    }
  `,count:S,knots:32,spray:360,age:.89,speed:.52,data:b=>[b*2*G/S,b%3*.5,h(b*3.2),0],specs:{halo:+M}});let u=e(T,0,0,.03,4.71,.26),x=a(5.78,.056);if(M){let b=t(new Ht.PlaneGeometry(3.21,4.89),`
      float cutoff=1.-smoothstep(.79,1.,r);
      float falloff=exp(-abs(p.x)*2.8);
      float rays=mist(vec2(p.x*24.+.14*sin(p.y+tm),p.y-tm*.27)+variation);
      float beam=pow(sat(rays*1.16),3.)*falloff*cutoff;
      col=mix(c0,c1,.19+.76*rays);
      a=.34*beam;
    `,v,2);b.material.blending=Ht.AdditiveBlending,b.position.y=-1,d(l,0,310)}o(b=>{v.position.y=(M?2.74:2.08)+.12*h(b*1.31),T.rotation.x=(M?-.36:-G*.49)+.11*h(b*.71),T.rotation.y=M?.27*h(b*.72):0,m.rotation.z=.19*b,A.rotation.z=-.31*b,A.rotation.x=.18*h(b*1.72),p(x,.71+.14*h(b*1.71)),p(u,.35+.23*h(b*1.96))})}function zn({draw:s,filaments:t,root:e,push:a,recipe:o}){let l=s(new Ht.PlaneGeometry(3.84,8.36),`
    vec2 g=p*vec2(1.92,4.18);
    vec2 q=abs(g)-vec2(.879,2.93);
    float d=length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-.14;
    float w=clamp(fwidth(d),.004,.12);
    float line=ink(d,.019+.14*w);
    float track=ink(d+.132,.006+.11*w);
    float field=1.-smoothstep(-.27,.0,d);
    float misty=mist(vec2(g.x*4.2,g.y*1.6+tm*.91));
    float index=g.y*1.11-tm*1.84;
    vec2 shaft=vec2(abs(g.x),fract(index+.5)-.5);
    float sd=shaft.y+.53*shaft.x-.22;
    float arrow=ink(sd,.051)*(1.-smoothstep(.47,.59,shaft.x));
    float tip=ink(sd+.156,.018)*(1.-smoothstep(.29,.49,shaft.x));
    float fire=exp(-abs(sd)*7.4)*(1.-smoothstep(.34,.61,shaft.x));
    float trackMarks=ink(fract(g.y*5.)-.5,.066)*ink(abs(g.x)-.927,.022);
    float phase=fract(tm*.56);
    float front=exp(-abs((.5+.16*g.y)-phase)*14.);
    float edge=exp(-abs(d)*6.)*(.5+.8*misty);
    float spill=exp(-abs(d)*3.)*misty;
    float light=line+.31*track+.58*trackMarks+.34*edge;
    float body=(.44*arrow+.36*tip+.31*fire+.26*front)*(.78+.51*front);
    float heat=light+.43*spill+field*body;
    col=mix(c0*.66,c1,.12+.73*sat(heat));
    col=mix(col,c2,.64*smoothstep(.42,1.39,heat))*(.67+.94*heat);
    a=(.29*field+.47*misty*field+heat)*(1.-smoothstep(.78,.97,max(abs(p.x),abs(p.y))));
  `,e,2);l.rotation.x=-Math.PI*.5,l.position.y=.069;let f=s(new Ht.PlaneGeometry(1,1),`
    float w=exp(-abs(p.y+1.)*1.9);
    float n=mist(vec2(p.x*27.-tm*1.9,p.y*1.8-tm));
    col=mix(c0*.61,c1,n);
    a=.73*w*n*(1.-smoothstep(.76,1.,abs(p.x)));
  `,e,3);f.scale.set(6.6,1.23,1),f.position.set(1.009,.67,0),f.rotation.y=-Math.PI*.5;let p=f.clone();p.position.x=-1.009,e.add(p),t({parent:e,path:`
    vec4 evaluatePath(float t,float u,out float light){
      float q=fract(t*.79+strand.y);
      float f=q-u*.23;
      float drift=.13*sin(3.3*f+4.*strand.z+t*2.);
      vec3 pos=vec3(strand.x*(1.027+drift),.14+.24*bell(q)*strand.z,5.83*(.5-f));
      light=.61*bell(q)*smoothstep(.0,.11,f);
      return vec4(pos,.048*bell(u));
    }`,count:12,knots:23,spray:215,age:.54,speed:.74,data:c=>[c%2===0?1:-1,c/12,Math.sin(c*7.9)*.5+.5,0]}),a(c=>{l.scale.x=.22+.78*Ht.MathUtils.smoothstep(c/(o.duration||2),0,.21),f.position.x=l.scale.x*1.009,p.position.x=-f.position.x})}function Mn({draw:s,parent:t,recipe:e,hash:a,heal:o=!1,up:l=!1}){let p=Math.max(5,Math.round((o?11:l?15:19)*(.37+.63*(e.density||1)))),c=new Ht.InstancedBufferGeometry().copy(new Ht.PlaneGeometry(1,1)),d=new Float32Array(p*4);c.instanceCount=p;for(let h=0;h<p;h++)d.set([h/p,a(h+412),a(h+19),a(h+54)],h*4);c.setAttribute("signature",new Ht.InstancedBufferAttribute(d,4));let n=s(c,`
    vec2 g=abs(p);
    float phase=vp.x;
    float variant=floor(7.*vp.y);
    float feather=max(.032,.72*fwidth(p.y));
    float thin=.034+.023*mode;
    float body=ink(g.x,thin)*(1.-smoothstep(.51,.57,g.y));
    float limb=ink(p.y-.047*variant+.61*g.x,thin)*(1.-smoothstep(.37,.45,g.x));
    float loop=ink(.76*g.x+abs(p.y-.17)-.29,thin);
    float base=ink(.84*g.x+abs(p.y+.34)-.17,thin);
    float gem=ink(length(vec2(p.x,p.y-.57))-.084,thin);
    float prong=ink(.84*g.x+abs(p.y)-.42,thin)*(1.-smoothstep(.09,.18,abs(p.y)));
    float radial=ink(r-.696,.021);
    float power=step(.51,vp.z);
    float rune=body;
    if(variant<1.5)rune+=limb+base+.41*radial;
    else if(variant<3.5)rune+=loop+base+.34*radial;
    else if(variant<4.5)rune+=prong+gem;
    else rune+=loop+.41*gem+.81*prong;
    if(isHeal>.5){
      float d=min(max(g.x-.132,g.y-.49),max(g.x-.49,g.y-.132));
      rune=1.-smoothstep(-feather,feather,d);
      rune+=.51*ink(r-.68,.021)*power;
    }
    float halo=exp(-r*r*5.);
    float beat=.63+.37*sin(phase*6.28+tm*2.9);
    col=mix(c1,c2,sat(.25+beat*.38+.33*rune))*(.81+.69*beat);
    a=(.61*sat(rune)+.29*halo)*(1.-smoothstep(.73,.96,r));
  `,t,5,`
    float age=fract(signature.x+tm*(isHeal>.5?.47:.21));
    float angle=6.283185*signature.x+tm*.52;
    float radius=raised>.5?2.54:1.97;
    float wave=.78+.22*sin(4.*angle+tm*1.3);
    float rise=raised>.5?.24+.31*sin(3.*angle-tm):.53+.12*sin(2.*angle+tm*.61);
    float size=raised>.5?.63:.54;
    if(isHeal>.5){
      float lift=age*age*(3.-2.*age);
      radius=.73+.63*signature.z+.33*lift;
      rise=.13+4.38*lift;
      angle+=.47*sin(age*4.73+signature.z*6.28);
      size=.51+.36*signature.y;
      vis=sin(3.14159*age);
    }
    vec3 loc=vec3(cos(angle)*radius,rise,sin(angle)*radius);
    vec3 side=vec3(-sin(angle),0.,cos(angle));
    vec3 upwards=vec3(.0,1.,.0);
    if(isHeal>.5){
      loc.xz+=wind*(.11*age*age);
      side=vec3(cos(angle*.36),0.,sin(angle*.36));
    }
    if(raised>.5)upwards=vec3(cos(angle),0.,sin(angle));
    loc+=size*(position.x*side+position.y*upwards);
    vis*=wave;
    vp=signature.xyz;
    mv=modelViewMatrix*vec4(loc,1.);
  `,"attribute vec4 signature;uniform float isHeal,raised;",{isHeal:{value:+o},raised:{value:+l}});return n.frustumCulled=!1,n.material.blending=Ht.AdditiveBlending,n}import*as Ra from"three";function Tn(s,t,e,a){let o=[],l=[],f=[],{PI:p,cos:c,sin:d}=Math,n=e===353||e===374,h=a?16:9,w=e===374||e===356||e===391||e===771,G=w?1.31:e===390?.66:1,M=n?.81:w?1.11:1;function v(A,S,k,u=1){let x=o.length/3;A.forEach(([b,F,z],O)=>{for(let ie=0;ie<S;ie++){let ae=ie*2*p/S,N=x+O*S+ie,W=x+O*S+(ie+1)%S;o.push(b<-.06?b*M:b,F*G*c(ae),F*G*u*d(ae)),l.push(k,z),O&&f.push(N-S,W-S,N,N,W-S,W)}})}v([[-2.15,.011,.1],[-2.12,.059,.7],[-2.02,.049,.4],[-1.98,.039,.2],[-.07,.041,.3],[.011,.036,.6]],h,0),[-2.04,-1.47,-1.41,-.41,-.35,-.28,-.22].forEach((A,S)=>{let k=S===0?.077:.055;v([[A-.021,k*.67,0],[A-.017,k,1],[A+.017,k,1],[A+.021,k*.67,0]],h,1)}),v([[-.17,.04,0],[-.095,.072,.16],[-.038,.082,.56],[.397,.006,1]],h,2),v([[n?-.107:-.193,.012,.63],[-.144,.058,.69],[-.018,.179,.86],[.063,.161,.76],[.198,.113,.9],[.414,.003,1]],8,2,.37);for(let A=0;A<3;A++){let S=a?15:6,k=o.length/3;for(let u=0;u<=S;u++){let x=u/S,b=-2.103+.618*x,F=A*p*2/3-.54*x;for(let z=0;z<3;z++){let O=.043+z*.079*(.36+.63*d(x**.75*p))*(1-x**4),ie=.17*(z===1);if(o.push(b*M,O*c(F+ie),O*d(F+ie)),l.push(3+z*.5,x),z&&u){let ae=k+u*3+z;f.push(ae-1,ae-3,ae,ae-1,ae-4,ae-3)}}}}let T=new Ra.BufferGeometry;T.setAttribute("position",new Ra.Float32BufferAttribute(o,3)),T.setAttribute("uv",new Ra.Float32BufferAttribute(l,2)),T.setIndex(f),T.computeVertexNormals();let m=s(T,`
    vec3 n=normalize(vn);
    vec3 view=normalize(ve);
    n*=sign(dot(view,n));
    float face=sat(dot(n,normalize(vec3(-.29,.83,.57))));
    float rim=1.-sat(dot(n,view));
    vec3 reflection=reflect(-view,n);
    float ridge=pow(sat(1.-abs(reflection.y-.35)*.8),6.);
    float edge=pow(rim,2.);
    float grain=noise2d(vp.xy*vec2(12.,185.));
    float hot=pow(sat(1.-abs(vp.x-.1*sin(tm*8.))),14.);
    if(uv0.x<.5){
      col=mix(vec3(.015,.007,.004),c0,.44+.29*grain)*(.46+.41*face);
      col+=c2*(.11*ridge+.13*edge);
    }else if(uv0.x<2.5){
      float bright=.19+.36*face+ridge*.54+edge*.51+pow(uv0.y,7.);
      float line=ink(abs(vp.y)-.07+.17*vp.x,.009);
      col=mix(.14*c0,.66*c1,bright)+c2*(.23*hot+line*.51+.19*ridge+.55*edge);
    }else{
      float w=uv0.x-3.;
      float barbs=ink(fract(uv0.y*19.-w*2.9)-.5,.056);
      float stripe=ink(uv0.y-.32,.047);
      col=mix(c0*.47,c2,.48*stripe+.17*barbs+.34*w);
      col+=c2*(pow(w,8.)+.31*ridge);
      a=(1.-smoothstep(.88,1.,w))*(.78+.22*barbs);
    }
  `,t,5);return m.material.depthWrite=!0,m}function qn(s,t,e,a,o=!1){let l=[],f=[],p=[],{PI:c,abs:d,sin:n,cos:h,sign:w}=Math,G=e===354,M=a?16:10;function v(S,k,u=M,x=1,b=!1){let F=l.length/3;S.forEach(([z,O,ie,ae=0,N=0],W)=>{for(let U=0;U<u;U++){let E=(U+.5)*2*c/u,oe=D=>w(D)*d(D)**x,X=z,R=ae+O*oe(h(E))+N*n(E)**2,Z=ie*oe(n(E));if(b?l.push(R,X,Z):l.push(X,R,Z),f.push(k,W/(S.length-1)),W){let D=F+W*u+U,_=F+W*u+(U+1)%u;p.push(D-u,_-u,D,D,_-u,_)}}})}v([[-2.49,.004,.004],[-2.37,.142,.133],[-2.28,.116,.104],[-2.23,.071,.068],[-1.71,.078,.073],[-1.59,.099,.085]],0);let T=(S,k,u)=>v([[S-u,k*.71,k*.71],[S-u*.72,k,k],[S+u*.72,k,k],[S+u,k*.71,k*.71]],1);T(-2.39,.133,.022),T(-2.24,.098,.039),T(-1.86,.104,.047);for(let S=0;S<6;S++)T(-2.19+S*.054,.084,.013);if(o){v([[-1.71,.081,.081],[-.83,.112,.112],[-.57,.196,.181],[-.39,.08,.08]],0);for(let k=0;k<4;k++)T(-1.68+.21*k,.116,.031);let S=(k,u)=>v(k.map(([x,b,F])=>[x,b,F,-.31]),u,M,.38,!0);S([[-1.12,.31,.32],[-1.06,.39,.39],[-.86,.37,.37],[-.67,.31,.31],[-.44,.34,.34],[-.33,.39,.36],[.33,.39,.36],[.44,.34,.34],[.67,.31,.31],[.86,.37,.37],[1.06,.39,.39],[1.12,.31,.32]],4);for(let k of[-1,1]){let u=(x,b,F,z=.039)=>S([[k*(x-z),b*.91,b*.91],[k*(x-.63*z),b,b],[k*(x+.63*z),b,b],[k*(x+z),b*.91,b*.91]],F);u(.49,.389,1,.072),u(.61,.359,1),u(.79,.398,1,.072),u(.98,.409,1,.037),S([[k*1.04,.39,.39],[k*1.08,.44,.44],[k*1.16,.44,.44],[k*1.21,.39,.39],[k*1.213,.004,.004]],2)}v([[-.78,.036,.038],[-.53,.29,.45],[-.32,.42,.49],[-.11,.29,.45],[.17,.036,.038]],1,M,.72),v([[-.57,.007,.32],[-.29,.29,.63],[-.02,.007,.32]],3,8)}else{let S=G?-.22:.37;v([[-1.73,.09,.04],[-1.58,.229,.079],[-1.39,.261,.086],[-1.22,.177,.081],[-1.06,.181,.079],[-.59,.161,.064],[-.36,.138,.059],[S-.09,.041,.016],[S,.004,.004]],2,12,.73),v([[-1.62,.054,.072],[-1.39,.086,.092],[-1.16,.046,.09],[-.47,.026,.067],[S-.14,.001,.018]],4,8,.78);for(let k of[-1,1]){let u=G?.67:1,x=(b,F)=>v(b.map(([z,O,ie,ae])=>[k*z*u,O,ie,ae]),F,a?12:8,.74,!0);x([[0,.151,.137,-1.62],[.14,.136,.11,-1.63],[.28,.084,.08,-1.68],[.39,.063,.071,-1.691],[.52,.083,.061,-1.638],[.64,.071,.051,-1.54],[.735,.051,.035,-1.43],[.823,.003,.003,-1.34]],1),x([[.11,.103,.057,-1.61],[.23,.058,.068,-1.57],[.31,.044,.058,-1.49],[.38,.023,.042,-1.42],[.43,.004,.01,-1.27]],2),x([[.43,.064,.068,-1.68],[.46,.079,.089,-1.67],[.51,.086,.069,-1.65]],3)}v([[-1.93,.017,.041],[-1.77,.165,.161],[-1.65,.228,.186],[-1.55,.18,.179],[-1.39,.096,.112],[-1.21,.003,.074]],1,12),v([[-1.82,.017,.08],[-1.64,.118,.24],[-1.44,.015,.085]],3,8)}let m=new Ra.BufferGeometry;m.setAttribute("position",new Ra.Float32BufferAttribute(l,3)),m.setAttribute("uv",new Ra.Float32BufferAttribute(f,2)),m.setIndex(p),m.computeVertexNormals();let A=s(m,`
    vec3 n=normalize(vn);
    vec3 view=normalize(ve);
    n*=sign(dot(view,n));
    float face=sat(dot(n,normalize(vec3(-.43,.71,.67))));
    float rim=1.-sat(dot(n,view));
    vec3 env=reflect(-view,n);
    float ridge=pow(sat(1.-abs(env.y-.48)*.74),5.);
    float streak=pow(sat(.5+.5*cos(vp.x*4.12-tm*5.+vp.y*1.67)),12.);
    float grain=noise2d(vp.xy*vec2(8.,126.));
    float metal=.17+.47*face+.41*ridge+.19*grain;
    float bevel=pow(rim,2.1)*(.73+.24*grain);
    float shine=.19*streak+.51*bevel+.39*ridge;
    vec3 steel=mix(vec3(.019,.024,.037),c1,.42)*metal+c2*shine;
    if(uv0.x<.5){
      float leather=.21*ink(fract(vp.x*19.+vp.y*2.)-.5,.094);
      col=mix(vec3(.013,.007,.004),c0,.23+.24*grain)*metal+c2*(.12*shine+leather);
    }else if(uv0.x<1.5){
      col=mix(c1,vec3(.69,.46,.17),.33)*metal*.79+c2*(shine+.17);
    }else if(uv0.x<2.5){
      float distanceToEdge=abs(vp.y)-(.17-.044*(vp.x+1.));
      float line=ink(distanceToEdge,.014)*smoothstep(-1.35,-1.21,vp.x);
      float tip=pow(uv0.y,9.);
      col=steel+c2*(.51*line+.39*tip+.24*streak);
    }else if(uv0.x<3.5){
      float flare=pow(sat(.5+.5*cos(tm*3.1)),3.);
      col=mix(c0,c2,.41+.49*ridge)*(.97+face+1.56*flare);
    }else{
      float w=abs(fract(vp.x*7.+.5)-.5);
      float detail=ink(.21*w+abs(vp.y)-.039,.014);
      float glint=pow(.5+.5*sin(vp.x*6.-tm*5.),3.);
      col=steel*.33+c2*detail*(.28+1.17*glint);
    }
  `,t,5);return A.material.depthWrite=!0,A}function An(s,t){let{id:e=1,kind:a,colors:o,style:l="stylized",seed:f=1,density:p=1,turbulence:c=1,mod:d=!1}=t,{sin:n,cos:h,abs:w,min:G,max:M,pow:v,sqrt:T,PI:m}=Math,A=2*m,S=K=>K-Math.floor(K),k=K=>S(n(68.138*K+f*.671)*31337.375),u=0,x=()=>k(++u),b=(...K)=>K.includes(e),F=K=>M(0,G(1,K)),z=K=>(K=F(K),K*K*(3-2*K)),O=(K,pe=1,te=0)=>S(K/pe+te),ie=new Fe.Group;s.add(ie);let ae=null,N=()=>ae={point:new Fe.Vector3,back:new Fe.Vector3(0,1,0),strength:1},W=l==="cinematic",U=t.lod||0,E=U<2&&t.quality!=="eco",oe=[],X=l==="toon"?1:l==="natural"||W?0:.44,R=K=>oe.push(K),Z=(K=ie)=>{let pe=new Fe.Group;return K.add(pe),pe},D=K=>({value:K}),_={c0:D(new Fe.Color(o[0])),c1:D(new Fe.Color(o[1])),c2:D(new Fe.Color(o[2])),tm:D(0),mode:D(X),turb:D(c),wind:D(new Fe.Vector2),variation:D(x()*8+1)},B=`
    varying vec2 uv0;
    varying vec3 vp, vn, ve;
    varying float vis;
    uniform vec3 c0,c1,c2;
    uniform float tm,mode,turb,variation,alpha;
    uniform vec2 wind;
  `,i=`
    float hsh(vec2 p){
      vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float noise2d(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hsh(i),hsh(i+vec2(1.,0.)),f.x),mix(hsh(i+vec2(0.,1.)),hsh(i+1.),f.x),f.y);
    }
    float mist(vec2 p){
      return .56*noise2d(p)+.29*noise2d(p*2.15+1.)+.15*noise2d(p*4.4-3.);
    }
    float sat(float a){return clamp(a,0.,1.);}
    float ink(float v,float width){
      float a=max(fwidth(v)*.65,.0001);
      return 1.-smoothstep(max(.0,width-a),width+a,abs(v));
    }
    vec3 hue(float v){
      float k=mix(sat(v),floor(4.*sat(v)+.15)*.25,mode*mode);
      vec3 palette=mix(mix(c0,c1,smoothstep(.03,.54,k)),c2,smoothstep(.5,.96,k));
      if(mode<.1)palette=mix(palette,vec3(dot(palette,vec3(.2126,.7152,.0722))),.21);
      return palette;
    }
    mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    const float tau=6.28318530718;
${W?`
    // A rotated, ridged fractal for the erosion of luminous boundaries.
    float vapor(vec2 st){
      mat2 m=mat2(1.619,1.203,-1.203,1.619);
      float f=noise2d(st)*.49;
      st=m*st+11.47;
      f+=noise2d(st)*.266;
      ${E?`st=m*st+14.712;
      f+=noise2d(st)*.14;
      st=m*st+15.327;
      f+=noise2d(st)*.069;
      return f+noise2d(m*st)*.035;`:"return f*1.14+.069;"}
    }
    float vein(vec2 p,float width){
      float d=abs(vapor(p)-.5);
      return exp(-d*width);
    }
    vec3 plasma(float heat){
      vec3 e=mix(c0*.33,c1,smoothstep(.07,.53,heat));
      e=mix(e,c2,smoothstep(.48,1.,heat));
      float spike=smoothstep(.87,1.14,heat);
      return mix(e,vec3(.98),spike*.38)*(.51+2.9*max(0.,heat-.48)+spike*1.14);
    }
`:""}
  `;function r(K,pe,te=ie,J=2,re="",he="",de={}){let me=new Fe.ShaderMaterial({uniforms:{..._,alpha:D(1),...de},transparent:!0,side:Fe.DoubleSide,depthWrite:!1,toneMapped:!1,vertexShader:B+he+`
      void main(){
        vis=1.;
        uv0=uv;
        vp=position;
        vn=normalMatrix*normal;
        vec4 mv=modelViewMatrix*vec4(vp,1.);
        #ifdef USE_INSTANCING
          mv=modelViewMatrix*instanceMatrix*vec4(vp,1.);
          vn=normalMatrix*mat3(instanceMatrix)*normal;
        #endif
        `+re+`
        ve=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,fragmentShader:B+Object.keys(de).map(xe=>"uniform float "+xe+";").join("")+i+`
      void main(){
        vec2 p=uv0*2.-1.;
        float r=length(p);
        vec3 col=c1;
        float a=1.;
        `+pe+`
        float opacity=sat(a*vis*alpha);
        if(opacity<.003) discard;
        gl_FragColor=vec4(col,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});me.forceSinglePass=!0;let ve=new Fe.Mesh(K,me);return ve.renderOrder=J,te.add(ve),ve}let C=un({draw:r,recipe:t,hash:k,detail:E,root:ie}),g=(K,pe)=>K.material.uniforms.alpha.value=pe,Y=(K,pe,te,J)=>r(new Fe.PlaneGeometry(K,K),pe,te,J);function j(K,pe,te,J,re,he=0){let de=r(new Fe.PlaneGeometry(re,re),`
      float core=exp(-19.*r*r);
      float halo=pow(max(0.,1.-r),2.);
      float spark=power*halo/(.15+abs(p.x*p.y)*530.);
      col=mix(c1,c2,sat(core+spark));
      a=halo*.74+spark;
${W?`
      float iris=exp(-6.*r);
      float slit=max(.006,.43*fwidth(p.y));
      float streak=exp(-abs(p.y)/slit-abs(p.x)*4.)*min(1.,.009/slit);
      float lobe=exp(-abs(p.x)*200.-abs(p.y)*8.);
      float star=(streak+.14*lobe)*power;
      a=(.61*iris+star*.75)*(1.-smoothstep(.76,1.,r));
      col=plasma(.59+.56*exp(-r*30.)+.71*star);
`:""}
    `,K,5,`
      mv=modelViewMatrix*vec4(0.,0.,0.,1.);
      mv.xy+=position.xy*vec2(length(modelViewMatrix[0].xyz),length(modelViewMatrix[1].xyz));
    `,"",{power:D(he)});return de.material.blending=Fe.AdditiveBlending,de.position.set(pe,te,J),de}function P(K=5,pe=.05,te=ie){let J=Y(K,`
      col=hue(1.-r);
      a=pow(max(0.,1.-r*r),2.)*.62;
${W?`
      a*=.57*(.37+vapor(p*4.+tm*.05));
      col=mix(c0,c1,.8);
`:""}
    `,te,0);return J.rotation.x=-m/2,J.position.y=pe,J.material.blending=Fe.AdditiveBlending,J}function V(K=2,pe=2.44,te=1.84,J=!1,re=ie){for(let he=0;he<K;++he){let de=Y(2*pe,`
        float off=r-.86+.02*turb*sin(uv0.y*16.+tm*4.)*sin(uv0.x*22.-tm*2.);
        float core=ink(off,.012+.008*mode);
        float edge=ink(off+.1,.004);
        float light=exp(-abs(off)*16.);
        a=core+edge*.68+light*.85+.25*(1.-smoothstep(-.4,.0,off))*smoothstep(-.8,-.4,off);
        col=hue(light*.64+core*.52+edge*.44);
${W?`
        vec2 st=p*6.+variation+tm*.31;
        float vort=vapor(st);
        float n=vapor(st*1.6+1.62*vort);
        float ring=off*.93 + (n-.53)*.165*turb;
        float foam=exp(-abs(ring)*49.);
        float ridges=vein(st*2.7+vort,17.)*exp(-abs(ring)*8.);
        float fault=ink(ring,.0045);
        float streak=ink(ring+.041+.012*n,.002)*smoothstep(.33,.74,n);
        float grit=exp(-abs(ring)*8.)*smoothstep(.38,.66,vort);
        a=(.46*foam+.65*fault+ridges*.51+.33*grit+.29*streak)*(1.-smoothstep(.92,1.,r));
        col=plasma(.18+foam*.44+fault*.58+.35*streak+.42*ridges);
`:""}
      `,re,2);de.rotation.x=-m/2,de.position.y=.065+.006*he,R(me=>{let ve=O(me,te,he/K+.135),xe=J?1-ve:ve;de.scale.setScalar(.05+.96*T(xe)),g(de,z(ve*9)*(1-z((ve-.62)/.38)))})}}function $(K=ie,pe=4.4,te=!0,J=1,re=0){let he=r(new Fe.PlaneGeometry(pe,pe),`
      float th=atan(p.y,p.x+.00001)/tau+.5;
      float lobes=n;
      float phi=fract(th*lobes+.5)-.5;
      float major=ink(r-.931,.009)+ink(r-.89,.0035)+ink(r-.731,.009);
      float ticks=ink(fract(th*lobes*12.+.5)-.5,.105)*step(.936,r)*step(r,.96);
      float dec=ink(abs(phi)*.34+abs(r-.937)-.033,.006);
      float q=floor(th*lobes*3.);
      vec2 v=vec2(fract(th*lobes*3.)-.5,(r-.811)*7.);
      float poly=ink(v.x,.044)*step(abs(v.y),.36);
      float rune=step(.24,hsh(vec2(q,variation))) * ink(abs(v.x)-abs(v.y)*.9,.05);
      float mark=step(.32,hsh(vec2(variation,q))) * ink(v.x-v.y-.22,.055);
      float text=step(abs(v.x),.28)*step(abs(v.y),.34)*sat(poly+rune+mark);
      float star=0.;
      if(center>.5) {
        float aa=cos(phi*tau/lobes)*r,bb=cos((.5-abs(phi))*tau/lobes)*r;
        star=ink(aa-.49,.007)+ink(bb-.49,.007)+ink(r-.28,.008)
             +ink(abs(phi)*.36+abs(r-.291)-.068,.006)+ink(r-.206,.005);
        vec2 diamond=abs(rot(tm*.6)*p);
        star+=ink(diamond.x+diamond.y-.15,.012)+step(diamond.x+diamond.y,.08);
      }
      float s=sat(major+ticks+dec+text+star);
      a=s+.25*exp(-abs(r-.84)*6.)*(1.-smoothstep(.93,.998,r))+.18*center*(1.-smoothstep(.65,.78,r));
      col=hue(.23+.6*s+.15*sin(tm*2.+th*tau*3.)+.16*text);
      if(grow>0.) a*=1.-smoothstep(grow,grow+.03,th);
${W?`
      float etch=vapor(p*13.+variation);
      float patina=noise2d(p*166.);
      float thread=ink(r-.697,.0017)+ink(r-.666,.0028)*step(.3,fract(th*133.));
      float pitch=fract(th*lobes*6.);
      float point=ink(length(vec2((pitch-.5)*.11,r-.682))-.015,.002);
      float thorn=ink(abs(phi)*.33-r+.31,.003)*step(.18,r)*step(r,.693);
      float fringe=exp(-abs(r-.876)*22.)*vapor(rot(.14*tm)*p*8.);
      float detail=(thread+point+.73*thorn*center)*step(th,grow<0.?1.:grow);
      float pulse1=.63+.28*sin(th*tau*4.-tm*2.4+r*17.)+.34*etch;
      float gleam=smoothstep(.64,.92,patina)*s;
      a=(a+detail+fringe*.44)*(.41+.57*etch+.24*patina)*pulse1;
      col=plasma(.17+(.56+.1*patina)*max(s,detail)*pulse1+.39*gleam+.14*etch);
`:""}
    `,K,3,"","",{n:D(e===621?5:5+f%4),center:D(te?1:0),grow:D(-1)});return he.rotation.x=-m/2,he.position.y=.083,R(de=>{he.rotation.z=de*.34*J,re&&(he.material.uniforms.grow.value=.004+G(1.02,O(de,re)*1.7)),g(he,.87+.13*h(3*de))}),he}function q(K,pe,te,J=1,re=0,he=ie){a!=="bolt"&&a!=="quake"&&a!=="crack"&&pe>=20&&(pe=Math.max(14,Math.ceil(pe*(E?W&&U===0?1.57:1.12:U===3?.48:.73))));let de=(pe+1)*K*2,me=new Float32Array(de*3),ve=new Float32Array(de*3),xe=new Float32Array(de*2),be=new Float32Array(de*2),Se=[],Ae=new Fe.BufferGeometry;for(let $e=0,Le=0;$e<K;$e++)for(let De=0;De<=pe;De++,Le+=2)xe[2*Le]=xe[2*Le+2]=De/pe,xe[2*Le+3]=1,De<pe&&Se.push(Le,Le+1,Le+2,Le+1,Le+3,Le+2);Ae.setIndex(Se);let je=($e,Le,De)=>Ae.setAttribute($e,new Fe.BufferAttribute(Le,De).setUsage(Fe.DynamicDrawUsage));je("position",me,3),je("normal",ve,3),je("uv",xe,2),je("stroke",be,2);let Be=r(Ae,`
      float d=abs(p.y);
      float pixel=clamp(.53*fwidth(p.y),.011,.23);
      float hard=mix(.14,.28,mode);
      float shine=1.-smoothstep(hard-pixel*.43,hard+.12+pixel*.41,d);
      float rim=1.-smoothstep(.25,.65,d);
      float glow=pow(max(0.,1.-d),1.6);
      float flick=.08*sin(tm*6.-uv0.x*32.);
      col=hue(.21+.48*rim+.37*shine+flick);
      a=shine*.71+rim*.28+glow*.92;
      if(skin>.5 && skin<1.5){
        float v=.33+.43*uv0.y+.1*sin(tm*3.-p.x*8.);
        col=hue(v+.32*ink(uv0.y-.845,.043));
        a=(1.-smoothstep(.8,1.,d))*(.12+uv0.y+.29*mode);
      }else if(skin>1.5){
        col=mix(c0*.24,hue(1.-d*2.),shine);
        a=1.-smoothstep(.68,.92,d);
      }
${W?`
      vec2 along=vec2(uv0.x*6.-tm*2.7+variation,uv0.y*4.);
      float roll=vapor(along+vec2(.26*tm,1.3));
      float fiber=vapor(vec2(uv0.x*11.-tm*5.,uv0.y*19.+roll*3.1*turb));
      float bias=.88+.16*sin(uv0.x*8.+tm*5.)+.16*roll;
      float abrasion=pow(sat(1.-roll),2.);
      float off=p.y+(roll-.5)*.21*turb;
      float width=clamp(fwidth(off)*.58,.012,.22);
      ${E?`
      float gust=noise2d(vec2(uv0.x*27.-tm*6.+variation,uv0.y*11.+fiber*1.21));
      float silk=ink(off-.27-.14*(roll-.5)-.08*(gust-.5),width+.014);
      float rimGrain=exp(-abs(fiber*.71+gust*.29-.51)*34.);
      `:"float gust=roll,silk=0.,rimGrain=0.;"}
      float hair=ink(off,width+.021);
      float vein1=ink(off+(.25-.11*roll),width+.012);
      float vein2=ink(off-(.41+.085*roll),width);
      float tail=pow(sat(1.-d),1.5);
      float wash=sat(1.4*tail-.4+fiber*.8)*smoothstep(.25,.68,roll);
      if(skin<.5){
        float filaments=ink(fiber-.54,.021)*tail;
        float energy=hair*.81+.21*vein1+.14*vein2+.76*exp(-abs(off)*9.)+.51*wash+.39*filaments;
        energy+=.22*silk*gust+.33*rimGrain*tail;
        a=energy*bias*(1.-smoothstep(.75,1.,d));
        col=plasma(.17+.65*energy+.31*hair+.19*fiber);
      }else if(skin<1.5){
        float spine=off-.59;
        float rimLit=ink(spine,.025+width);
        float tendril=ink(spine+.113+.03*roll,width)*.75;
        float fold=ink(spine+.67+.1*roll,width)*.34*smoothstep(.26,.65,fiber);
        float padding=smoothstep(-1.,.51,off)*(1.-smoothstep(.62,1.,off));
        float soot=smoothstep(.12,.94,fiber)*padding;
        float pulse2=exp(-abs(spine)*9.);
        float flow=exp(-abs(fiber-.57)*46.)*padding;
        float arc=ink(spine+.26+.072*gust+.09*fiber,width)*(.28+.73*gust);
        float heat=.32*wash+.22*flow+.39*soot+.59*pulse2+rimLit+.27*tendril+.22*fold;
        heat+=.3*arc+.19*rimGrain*padding;
        col=plasma(.91*heat*bias+.15+.09*roll);
        a=(.26*wash+soot+.61*pulse2+.39*flow+rimLit+.6*tendril+fold+.37*arc)
           *(.72+.49*roll)*(1.-smoothstep(.79,1.,d));
      }else{
        float split=abs(off)+.31*(fiber-.53);
        float depth=1.-smoothstep(.03,.61,split);
        float lava=exp(-split*split*70.)*smoothstep(.21,.57,roll);
        float heat=exp(-abs(split-.41)*22.)*.61*roll;
        col=mix(vec3(.006,.004,.003),plasma(.41*roll+.9*lava+.66*heat),sat(lava+.58*heat));
        a=sat(depth+heat+.28*wash)*(1.-smoothstep(.72,.93,d));
      }
`:""}
${!W&&l!=="toon"?`
      float twine=noise2d(vec2(uv0.x*13.-tm*4.+variation,p.y*5.));
      float peel=ink(p.y+.32+.1*(twine-.5),.016+pixel);
      float braid=ink(p.y-.52+.17*(twine-.5),.021+pixel);
      col+=c2*(.22*peel+.14*braid)*(.37+twine);
      a*=.83+.28*twine;
`:""}
    `,he,4,`
      vec2 delta=(modelViewMatrix*vec4(normal,0.)).xy;
      vec2 side=vec2(-delta.y,delta.x)/max(.00001,length(delta));
      mv.xy+=side*stroke.x*length(modelViewMatrix[0].xyz);
      vis=stroke.y;
    `,"attribute vec2 stroke;",{skin:D(re)});Be.frustumCulled=!1;let Ie;function Ce($e,Le,De,Qe,gt=1){me[Ie*3]=me[Ie*3+3]=$e,me[Ie*3+1]=me[Ie*3+4]=Le,me[Ie*3+2]=me[Ie*3+5]=De,be[Ie*2]=-(be[Ie*2+2]=Qe*J*(W?re===1?1.21:1.55:1)),be[Ie*2+1]=be[Ie*2+3]=gt}return R(($e,Le,De)=>{Ie=0;for(let Qe=0;Qe<K;Qe++)for(let gt=0;gt<=pe;gt++,Ie+=2)te(Qe,gt/pe,$e,Le,De,Ce,gt);for(let Qe=0,gt=0;Qe<K;++Qe)for(let $t=0;$t<=pe;$t++,gt+=6){let Xe=$t?gt-6:gt,Ee=$t===pe?gt:gt+6;for(let ot=0;ot<3;ot++)ve[gt+ot]=ve[gt+ot+3]=me[Ee+ot]-me[Xe+ot]}Ae.attributes.position.needsUpdate=Ae.attributes.normal.needsUpdate=Ae.attributes.stroke.needsUpdate=!0}),W&&!d&&(a==="slash"||a==="projectile"||a==="meteor"||a==="trail"||a==="nova"||a==="implosion"||a==="aura"&&b(419,433,537,710))&&L(he,a==="meteor"||a==="nova"?2:3,a==="trail"?165:360,Be),Be}function L(K,pe,te,J=null){if(!W||d)return;let re=Math.max(32,Math.round(te*p)),he=new Fe.InstancedBufferGeometry().copy(new Fe.PlaneGeometry(1,1));he.instanceCount=re;let de=new Float32Array(re*4),me=new Float32Array(re*4);for(let xe=0;xe<de.length;xe++)de[xe]=k(xe+526);he.setAttribute("flash",new Fe.InstancedBufferAttribute(de,4)),he.setAttribute("birth",new Fe.InstancedBufferAttribute(me,4).setUsage(Fe.DynamicDrawUsage));let ve=r(he,`
      float z=exp(-14.*p.x*p.x*(1.-.33*p.y)-3.*p.y*p.y);
      float heart=exp(-57.*p.x*p.x-8.*p.y*p.y);
      float flicker=.86+.14*sin(tm*13.+uv0.y*7.+vp.x*18.);
      a=(z*.92+heart*.85)*flicker*(1.-smoothstep(.76,1.,r));
      col=plasma(.37+.39*z+.56*heart+.11*vis);
    `,K,6,`
      float phase=fract(tm*(.41+flash.w*.38)+flash.x);
      float ang=6.283185*(flash.y+tm*.041);
      float size=.009+pow(flash.z,3.)*.039;
      float flashRate=sin(phase*3.141592);
      vec3 direction=vec3(cos(ang),flash.z-.32,sin(ang));
      vec3 loc=birth.xyz;
      if(profile<.5){
        float rr=.51+flash.w*1.69;
        loc=vec3(cos(ang)*rr,.06+4.12*phase,sin(ang)*rr);
        loc.xz+=wind*.14*phase*phase+vec2(sin(phase*19.+variation),cos(phase*13.+variation))*.11;
        direction.y=1.79;
        vis=flashRate*flashRate*(.42+.5*sin(tm*5.+flash.x*198.));
      }else if(profile<1.5){
        float elev=flash.w*2.-1.;
        float radius=2.14+.16*sin(phase*13.8);
        loc=radius*vec3(sqrt(max(.0,1.-elev*elev))*cos(ang),elev,sqrt(max(.0,1.-elev*elev))*sin(ang));
        loc.xz+=wind*.013*phase;
        vis=flashRate*flashRate;
      }else{
        float age=phase*phase;
        float space=profile<2.5?1.32:.79;
        loc+=direction*(.017+age*space);
        loc.xz+=.043*wind*age;
        loc.y+=age*(.57-.92*phase);
        vis=birth.w*(1.-age)*(.36+.85*flash.w);
      }
      vec2 lateral=(modelViewMatrix*vec4(direction,0.)).xy;
      lateral/=max(.0001,length(lateral));
      vec2 front=vec2(-lateral.y,lateral.x);
      float lengthAxis=profile<1.5?1.28:(1.6+4.8*flash.w);
      mv=modelViewMatrix*vec4(loc,1.);
      mv.xy+=(front*position.x+lateral*position.y*lengthAxis)*size*length(modelViewMatrix[0].xyz)*2.;
    `,"attribute vec4 flash,birth;uniform float profile;",{profile:D(pe)});if(ve.frustumCulled=!1,ve.material.blending=Fe.AdditiveBlending,J){let xe=J.geometry.attributes,be=xe.position.array,Se=xe.stroke.array,Ae=xe.position.count/2;R(()=>{for(let je=0;je<re;je++){let Be=Math.floor(de[je*4+1]*Ae);me[je*4]=be[Be*6],me[je*4+1]=be[Be*6+1],me[je*4+2]=be[Be*6+2],me[je*4+3]=Se[Be*4+1]}he.attributes.birth.needsUpdate=!0})}}function le(K,pe=1,te={}){let{shield:J=0,black:re=0,hex:he=0}=te,de=W&&b(371,372,373,378,380,410,411,554,555,582),me=E?W?68:48:U===3?20:32,ve=de?new Fe.IcosahedronGeometry(pe,[12,9,6,4][U]??9):new Fe.SphereGeometry(pe,me,Math.floor(me*.625));if(de){let be=ve.attributes.position;for(let Se=0;Se<be.count;++Se){let Ae=be.getX(Se),je=be.getY(Se),Be=be.getZ(Se),Ie=1+.088*n(Ae*11+f)*n(je*14-Be*3)+.069*h(je*7-Ae+Be*24)+.041*n(61*je+Ae*53-Be*26);be.setXYZ(Se,Ae*Ie,je*Ie,Be*Ie)}ve.computeVertexNormals()}let xe=r(ve,`
      vec3 v=normalize(vp);
      float edge=pow(1.-sat(dot(normalize(vn),normalize(ve))),1.45);
      float a1=atan(v.x,v.z+.00001);
      vec2 coord=vec2(a1*2.+tm,v.y*6.-tm*.4);
      float spirals=mist(rot(tm*.22+v.y*2.)*v.xz*4.5+v.y+vec2(tm*.21,v.y-tm*.28));
      float veins=.5+.5*sin(v.y*14.+a1*3.+turb*spirals*9.-tm*2.);
      float glint=pow(max(0.,dot(normalize(vn),normalize(vec3(-.32,.56,1.)))),40.);
      float pattern=0.;
      if(hex>.5){
        const vec2 S=vec2(1.,1.73205);
        vec2 grid=vec2(uv0.x*30.,uv0.y*15.);
        vec2 x=mod(grid,S)-S*.5;
        vec2 y=mod(grid+S*.5,S)-S*.5;
        vec2 g=abs(dot(x,x)<dot(y,y)?x:y);
        float dist=max(g.x,dot(g,vec2(.5,.866025)));
        pattern=ink(dist-.49,.016);
      }
      if(shield>.5) {
        float ring=exp(-28.*abs(length(v-vec3(.26,.26,.93))-fract(tm*.41)*2.));
        float scan=pow(.5+.5*sin(v.y*3.-tm*2.5),12.);
        float detail=pattern*(.3+.3*spirals+.42*scan);
        col=hue(.22+edge*.78+detail*.69+scan*.21+ring*.8+glint);
        a=.18+.69*edge+detail+.14*spirals+glint*.5+ring*.73+.05*veins;
      } else {
        float color=(.21+spirals*.56+.15*veins+.58*glint)*(1.-black);
        col=mix(hue(color),c0*.065,black)+c2*pow(edge,3.);
        col+=c1*edge*1.1;
      }
${W?`
      vec2 sheet=v.xy*3.1+v.z*vec2(1.63,-1.37);
      float cloud=vapor(sheet*1.8-vec2(tm*.14,tm*.27));
      float striation=vapor(sheet*4.+cloud*2.7+tm*.41);
      float filigrain=noise2d(sheet*41.);
      float discharge=vein((sheet+.39*cloud)*4.3+tm*.16,28.);
      if(shield>.5){
        float arc=length(v-vec3(.26,.26,.93));
        float surge=abs(arc+.13*(cloud-.5)-fract(tm*.41)*2.);
        float front=exp(-surge*18.);
        float blast=pow(sat(1.-surge),8.)*discharge;
        float crackle=discharge*pow(sat(cloud*1.46),3.)*striation;
        float grain=step(.73,filigrain)*striation*edge;
        float mesh=pattern*(.09+.59*cloud*cloud+.79*front+.24*edge);
        float glancing=pow(edge,.63)*(.4+.47*cloud);
        float sparkle=pow(edge,4.)*2.;
        float charge=sat(mesh+.19*front+.57*blast+glancing+.48*crackle+.38*grain);
        col=plasma(.11+.83*charge+.23*edge+.25*discharge+.64*blast)+c2*(sparkle+.34*glint);
        a=.042+.49*mesh+.17*cloud*striation+.86*glancing+glint*.43+.33*crackle+.56*front+.42*blast;
      }else if(rock>.5){
        vec2 st=(vp.xy+vec2(.73,.45)*vp.z)*4.1;
        float coarse=vapor(st);
        float slag=vapor(st*3.3+coarse*2.2);
        float pit=vein(st*1.33+slag,28.);
        vec3 N=normalize(cross(dFdx(ve),dFdy(ve)));
        float diffuse=.09+max(0.,dot(N,normalize(vec3(-.5,.9,.8))));
        float temperature=smoothstep(.34,.8,coarse+.12*slag);
        float cracks=pit*smoothstep(.25,.65,coarse);
        float emission=sat(temperature*.91+cracks*.76+edge*.54)*.98;
        vec3 mineral=mix(vec3(.021,.017,.014),c0*.16,coarse)*diffuse*(.17+.91*slag);
        col=mineral+plasma(emission+.18)*emission*(.07+hotStone*1.63);
      }else if(nova>.5){
        float shell=pow(edge,1.32);
        float filament=vein(sheet*2.6+tm*.28+striation,21.);
        float impact=cloud*striation*1.47+.63*filament*striation;
        col=plasma(impact+.29+.45*shell);
        a=(.092+.18*cloud+.62*shell+.71*filament*striation)*smoothstep(.17,.57,cloud+.21*filament);
      }else{
        float whorl=vapor(rot(2.4*cloud+tm*.33)*sheet*1.78+vec2(.51,tm*.37));
        float plume=vapor(sheet*2.2+1.6*whorl+vec2(-tm*.28,.16));
        float fold=exp(-abs(plume-.57)*23.);
        float corona=sat(whorl*.53+striation*.33+fold*.35+.45*edge);
        col=mix(plasma(.21+corona),c0*.024+vec3(.003),black);
        col+=plasma(.57+edge*.41)*pow(edge,2.)*(.54+.71*cloud);
        a=black>.1?1.:sat(.51+plume+.4*discharge-edge*.31);
      }
`:""}
    `,K,2,"","",{shield:D(J),hex:D(he),black:D(re),rock:D(de?1:0),hotStone:D(b(410,411)?1:0),nova:D(a==="nova"||a==="implosion"?1:0)});return xe.material.side=Fe.FrontSide,xe}function ee(K,pe=1.5,te=3,J=.42){q(te,54,(re,he,de,me,ve,xe)=>{let be=re*A/te+de*(1.9+.3*k(re))-he*4.7,Se=pe*(1+(W?.04:.12)*n(2*be+de*.7+re*2.1)),Ae=h(be)*Se,je=n(be)*Se,Be=J*n(3.84*re+.37*de+2);xe(Ae,je*n(Be)+.15*n(de*2+re*4.1),je*h(Be),(.08+.07*k(re))*n(m*he)*(W?.37:1),W?.52:.9)},1,1,K)}function ne(K=ie,pe=1.2,te=5.75,J=1){let re=r(new Fe.CylinderGeometry(pe*.77,pe,te,48,1,!0),`
      float up=uv0.y;
      float face=abs(dot(normalize(vn),normalize(ve)));
      float v=.5+.5*cos(tau*uv0.x*19.+up*.17*turb*sin(tm*.7));
      float bands=pow(v,8.)*(.44+.56*sin(tau*uv0.x*5.-tm*1.4));
      float pulse=.5+.5*sin(up*6.-tm*2.);
      float rays=pow(face,6.);
      float core=pow(face,24.);
      col=hue(.21+.31*rays+.38*core+.28*bands+.1*pulse);
      a=(.14+rays*.34+core*.55+bands*.29+pulse*.11)
        *smoothstep(.06,.68,face)*(1.-smoothstep(.62,1.,up));
${W?`
      float n=vapor(vec2(uv0.x*95.+variation+sin(up*7.-tm)*.5,up*3.6-tm*.48));
      float thread=vapor(vec2(uv0.x*188.+6.*n,up*1.6-tm*.68));
      float ribbon=pow(thread,3.)*4.;
      float charge=.23*n+.54*ribbon+.63*core;
      a*=.68*(.21+1.31*thread)*smoothstep(.28,.71,n)+.18*core;
      col=plasma(charge+.2*up);
`:""}
    `,K,3);return re.material.side=Fe.FrontSide,re.position.y=te/2,R((he,de,me)=>{let ve=1+.07*n(he*3.1)+.035*n(8*he);re.scale.set(ve,1,ve),re.rotation.y=he*.27;let xe=.003*me,be=-.003*de;re.rotation.x=xe,re.rotation.z=be,re.position.x=-be*te*.5,re.position.z=xe*te*.5,g(re,J)}),re}function ue(){let K=b(685,763,864,892,960),pe=b(769,800,857,858,753),te=Z();te.position.y=pe?.17:2.17,te.rotation.x=pe?-m/2:-.12,te.scale.x=K?.36:pe?1:.79;let J=Y(4.5,`
      vec2 v=p;
      float m=mist(rot(tm*.6)*p*3.1+vec2(tm*.14,.0));
      float dist=r+.056*(m-.5)*turb;
      float k=atan(p.y,p.x+.00001);
      vec2 q=rot(4.*r+tm*.56+1.25*m*turb)*v;
      float waves=mist(vec2(q.x*4.,q.y*3.)+vec2(0.,tm*.53));
      float wisps=sin(k*4.+dist*22.+tm*3.+turb*waves*9.)*.5+.5;
      float rift=smoothstep(.0,.85,dist);
      float halo=exp(-19.*abs(dist-.767));
      float peak=ink(dist-.765,.008);
      float filaments=pow(wisps,4.)*waves;
      float sh=hsh(floor(q*64.));
      float dots=step(.987,sh)*ink(length(fract(q*64.)-.5),.09);
      col=hue(.14+waves*.42+filaments*.29+rift*.13+halo*.38+peak*.38);
      col=mix(c0*.08,col,smoothstep(.03,.78,dist));
      col+=c2*(dots*.93+peak*.6);
      a=(1.-smoothstep(.72,.79,dist))+.7*halo*(1.-smoothstep(.9,1.,r));
    `,te,1),re=$(te,4.59,!1,-1);re.rotation.set(0,0,0),re.position.set(0,0,.01),K&&(re.visible=!1);let he=Z(te);he.rotation.x=m/2,ee(he,1.9,K?3:5,.16),R((de,me,ve)=>{let xe=O(de,3.8,.24),be=b(860,865,867)?z(xe*3.8)*(1-z((xe-.72)*4)):.97+.015*n(3*de);te.scale.set((K?.36:pe?1:.79)*be,be,be),te.rotation.z=.026*me*n(.74*de)+.019*ve,e===866&&g(J,.86+.13*n(de*19))}),P(5)}function fe(){let K=b(659,765,795,955,965),pe=a==="eclipse",te=Z(),J=pe?1.52:K?1.05:b(765,605,649)?1.45:1.04,re=le(te,J,{black:K||e===84?1:0,shield:b(605,649)?1:0});if(e===682){let de=Z(te),me=Y(1.43,`
        float s=atan(p.y,p.x+.0001);
        float iris=.4+.2*cos(s*44.+2.*tm)+.12*sin(s*65.)+.13*cos(16.*r);
        float slit=length(p*vec2(2.5,1.));
        float highlight=length(p-vec2(-.18,.27));
        col=mix(c0*.06,hue(iris+.24),smoothstep(.42,.48,slit));
        col+=c2*(1.-smoothstep(.07,.1,highlight));
        a=1.-smoothstep(.74,.88,r);
      `,de,5);me.position.z=J,R(ve=>{de.rotation.set(-.31+.12*n(ve),.27*n(ve*1.6),.04*h(ve))})}let he=j(te,0,0,0,J*4.8);if(he.renderOrder=1,pe||K){let de=Y(J*3.8,`
        float k=atan(p.y,p.x+.00001);
        float turbulence=mist(8.*rot(r*4.+tm*.24)*p+vec2(.0,tm*.88));
        float w=sin(k*41.+tm*3.+r*7.+turbulence*6.)*.5+.5;
        float line=exp(-abs(r-.548)*26.);
        col=hue(line*.94+turbulence*.5);
        a=step(.48,r)*sat(line+pow(w,3.)*turbulence*.72+
            .18)* (1.-smoothstep(.57,.84+.16*turbulence,r));
      `,te,1);if(de.rotation.x=-.31,K&&!pe){let me=Z(te);me.rotation.z=.28,ee(me,1.7,8,.13)}}else{ee(te,J*1.41,3+e%3,.88);let de=$(te,J*3.2,!1,-1);de.rotation.x=.42,L(te,0,120);let me=b(698,941,515)?5:2;for(let ve=0;ve<me;ve++){let xe=Z(te);le(xe,.12+ve*.02),j(xe,0,0,0,1.3,.24),R(be=>{let Se=be*(1.9+.3*(ve%2))+ve*A/me;xe.position.set(1.69*h(Se),.75*n(Se*2),1.69*n(Se))})}}R((de,me,ve)=>{if(te.position.set(.03*me*h(.81*de),2.34+.16*n(.7*de+1),.03*ve*n(.74*de)),re.rotation.y=.53*de,te.rotation.z=.11*n(.4*de),g(he,.68+.23*n(de*2.7)),te.scale.setScalar(1+.033*n(de*3)),b(489,557)){let xe=O(de,3.8,.4);te.position.set((xe-.5)*5.92,J+.03,0),te.rotation.z=-xe*A,te.scale.setScalar((e===489?.44+.86*xe:1)*z(xe*7)*(1-z((xe-.85)*7)))}}),P()}function y(){let K=b(802,805,807,813,814,815,816,820,822,843,945)||e%5===0,pe=b(804,805,718,831,843),te=b(801,803,839,850),J=Z(),re=e===831?3:1;J.position.y=te?.45:1.94;let he=re>1?1.1:te?2.36:2.03;for(let me=0;me<re;me++){let ve=Z(J);if(le(ve,he,{shield:1,hex:K?1:0}),le(ve,he*1.045,{shield:1,hex:K?0:1}),pe){let xe=$(ve,he*2,!0);xe.rotation.x=0,xe.position.set(0,0,he+.01),ve.scale.z=.16;let be=A*me/re;ve.rotation.y=be,re>1&&ve.position.set(1.52*n(be),0,1.52*h(be))}}pe?L(J,1,160):(ee(J,he*1.03,3,.68),L(J,1,390)),b(668,669,848)&&Q("clock"),P();let de=$(ie,te?4.95:3.64,!1);R((me,ve,xe)=>{let be=O(me,3,.16),Se=e===844?v(1-be,1.6)+.02:1;J.scale.setScalar(Se),J.rotation.y=re>1?.57*me:0,g(de,.66+.25*n(2*me)),de.scale.setScalar(1+.035*n(2.4*me))})}function I(){if(a==="laser"){let re=e===657,he=re?5:3;q(he,42,(de,me,ve,xe,be,Se)=>{let Ae=me*12-ve*8+A*de/he,je=de===0?0:re?(de-2.5)*me:.25*n(m*me);Se((me-.5)*5.8,2.1+(me-.5)*.8+(re?je:je*n(Ae))+.012*xe*n(9*me+ve),je*h(Ae)*.5+be*.047*n(me*m),(de===0?.44:.102)*(1+.12*n(34*me+6*ve)),.95)}),j(ie,-2.74,1.72,0,3.7,1),j(ie,2.8,2.5,0,2.8,.7);return}let K=e>=984&&e<=986;if(!d&&b(77,78,92,748)){let re=e===78?7:4;for(let he=0;he<re;++he){let de=Z(),me=.64+(e===92?-.28:.16)*k(he);de.position.set((he/(re-1)-.5)*3.76,0,k(he+5)*2-1);let ve=ne(de,.32+k(he+8)*.67,7.85,.49);R((xe,be,Se)=>{de.rotation.z=me+.026*n(xe*.71+he)+.011*be,de.rotation.x=.021*Se,g(ve,.33+.17*n(xe*.73+he))})}P();return}let pe=b(716,758,954),te=pe?6:1;for(let re=0;re<te;++re){let he=Z();re&&he.position.set(1.9*h(re*A/(te-1)),0,1.9*n(re*A/(te-1))),ne(he,re?.46:K?.39:1.1,5.7,d?.67:1),!re&&!d&&j(he,0,.33,0,3.8,.61)}if(P(4.87),d)return;if(K){let re=r(new Fe.OctahedronGeometry(.27),`
        col=hue(.61+normalize(vn).x*.36+.12*sin(4.*tm));
      `,ie,5);re.scale.y=1.36,re.material.depthWrite=!0,R(he=>{re.rotation.y=he*1.6,re.position.y=1.03+.16*n(2*he)})}let J=3+Math.round(4*p);q(J,42,(re,he,de,me,ve,xe)=>{let Se=de*(1.1+k(re)*.67)+re*A/J+he*5.2,Ae=(K?.31:1)*(.51+k(re)*.72);xe(Ae*h(Se)+me*.022*he,.04+5.25*he,Ae*n(Se)+ve*.022*he,.05+.06*k(re+1),n(m*he)*.8)},1,1),K||V(2,2.43)}function H(){if(!d&&b(709,434,490)){kn({id:e,draw:r,glint:j,pool:P,push:R,root:ie,child:Z,opacity:g,filaments:C,suspension:L,recipe:t});return}let K=a==="heal",pe=a==="runes",te=!d&&b(242,284,334,442,656,684,692,694,714,728,749,760,761,786,890,911,913,923,931,940,944,972,973),J=Z();te&&(J.rotation.x=1.27,J.position.y=2.24);let re=b(760,761,911)?"skull":b(714,940)?"cross":b(913,931,972)?"mark":b(923,944)?"shield":"",he=$(J,d?4.36:4.7,!re&&(pe||K),1,e===868?3.7:0);if(!d){if(re&&Q(re),(pe||K)&&Mn({draw:r,parent:J,recipe:t,hash:k,heal:K,up:te}),L(ie,0,350),P(5.36),te||e===656){j(J,0,0,0,3.44,.37);let de=$(J,e===656?3.7:2.85,!1,-1);de.position.y=.23,R((me,ve,xe)=>{J.rotation.z=ve*.018,J.position.y=2.28+.11*h(me*1.9)+xe*.011})}if(!te){ne(ie,1.84,3.8,.37);let de=Math.max(2,Math.round((pe?3:6)*p)),me=b(914,922,929,930),ve=pe?0:K?1:f%4+2;C({parent:ie,count:de,path:`
          vec4 evaluatePath(float t,float v,out float light) {
            float phase=fract(strand.x+t*(.24+.17*strand.w));
            float height=descending>.5?1.-phase:phase;
            float theta=TAU_*strand.x+t*1.28-v*3.64;
            float r=1.16+.47*strand.z+.17*sin(t+v*6.);
            float h=.13+3.69*height-.75*(v-.5)*(1.-2.*descending);
            if(profile>1.5 && profile<2.5){
              r*=.7+.35*bell(v);h=.21+3.61*v;
              theta+=2.72*sin(phase*TAU_);
            }else if(profile>2.5 && profile<3.5){
              r+=.33*sin(v*4.7+strand.y+t);
              h=.23+3.63*bell(v)*(.53+.47*strand.z);
            }else if(profile>3.5 && profile<4.5){
              h=.14+4.*v;
              r*=.57+.56*bell(1.-v);
              theta=TAU_*strand.x+t*.62+1.57*bell(v);
            }else if(profile>4.5){
              h=.39+1.73*bell(v)+1.2*phase;
              r+=.37*sin(v*6.+t);
              theta+=3.8*phase;
            }
            vec3 loc=vec3(r*cos(theta),h,r*sin(theta));
            loc.xz+=.033*wind*h;
            float width=(.083+.098*strand.w)*bell(v);
            light=.79*bell(phase)*smoothstep(.0,.21,h);
            return vec4(loc,width);
          }`,data:xe=>[xe/de,k(127+xe),k(83+xe),k(113+xe)],specs:{descending:+me,profile:ve},knots:56,spray:E?137:0,age:.72,speed:.51})}R(de=>{he.scale.setScalar(.97+.026*n(de*1.7))})}}function Q(K){let pe={skull:`
        vec2 q=vec2(abs(p.x),p.y);
        float face=max(length((q-vec2(.0,.17))*vec2(1.,1.09))-.77,-q.y-.41);
        float jaw=max(q.x-.46,abs(q.y+.5)-.28);
        float teeth=max(q.y+.59,abs(fract(q.x*4.+.55)-.5)-.07);
        float hole=length(rot(.4)*(q-vec2(.32,.08))*vec2(.87,1.1))-.19;
        float nose=q.x+abs(q.y+.27)*.62-.104;
        float empty=min(teeth,min(hole,nose));
        float d=min(face,jaw);
        col=mix(c0*.18,hue(.73+.19*q.y),smoothstep(-.02,.0,empty));
        col=mix(c0*.38,col,1.-smoothstep(-.03,.0,d));
        a=1.-smoothstep(.032,.048,d);
      `,heart:`
        vec2 q=p*1.16;
        float d=length(vec2(q.x,q.y+.24-.72*sqrt(abs(q.x))))-.84;
        col=hue(.37-d*.83+.17*q.y);
        a=1.-smoothstep(-.01,.01,d);
      `,clock:`
        float ang=atan(p.x,p.y+.00001);
        float speed=1.+.25*variation;
        float longHand=max(abs((rot(tm*speed)*p).x)-.023,abs((rot(tm*speed)*p).y-.31)-.32);
        float shortHand=max(abs((rot(.144*tm*speed+2.)*p).x)-.04,abs((rot(.144*tm*speed+2.)*p).y-.23)-.23);
        float ticks=ink(fract(ang*12./tau+.5)-.5,.043)*step(.69,r)*step(r,.81);
        float lines=ink(r-.89,.018)+ticks+1.-smoothstep(-.005,.008,min(shortHand,longHand));
        col=hue(.09+.79*lines);a=lines+.41*step(r,.92);
      `,mark:`
        float circle=ink(r-.7,.04)+ink(r-.18,.032);
        float mark=step(.49,r)*step(r,.97)*ink(min(abs(p.x),abs(p.y)),.0625);
        a=sat(circle+mark)+.28*step(r,.68);col=hue(.12+.86*(circle+mark));
      `,shield:`
        vec2 q=vec2(abs(p.x),p.y);
        float s=max(max(q.x-.66,q.y-.85+.39*q.x),-q.y-.85+.84*q.x*q.x);
        float seam=abs(p.x-.12*sin(7.*p.y));
        col=mix(hue(.64+.17*s+.22*p.y),c2,ink(s+.13,.038));
        a=step(s,.0)*smoothstep(.018,.05,seam);
      `,cross:`
        float d=min(max(abs(p.x)-.13,abs(p.y)-.91),max(abs(p.y-.18)-.14,abs(p.x)-.67));
        col=hue(.7-.26*d+.16*sin(4.*tm));
        a=1.-smoothstep(.0,.019,d);
      `}[K],te=Y(K==="clock"?3.74:2.63,W?pe+`
      float erosion=vapor(uv0*19.+vec2(tm*.24,1.));
      float detail=vein(p*8.+erosion,28.);
      a*=.61*erosion+.31*detail+.28;
      col=mix(col,plasma(.71+detail*.32),.58*detail)*(.27+.84*erosion+.22*detail);
    `:pe,ie,6);te.rotation.x=-.31,R((J,re,he)=>{te.position.set(re*.025,2.24+.095*n(J*2.7),.24+he*.032),te.scale.setScalar(K==="heart"?1+.19*v(.5+.5*n(6.7*J),6):1+.02*n(J*2.3))}),K==="heart"&&j(ie,0,2.24,0,4,.27)}function ce(){let K=e===419;if(yn({recipe:t,draw:r,root:ie,detail:E,hash:k,filaments:C}),K&&q(7,28,(pe,te,J,re,he,de)=>{let me=J*3.8+pe*1.81+te*5.2;de((pe-3)*.33*te+re*.1*te,2.38-2.27*te,.33*n(me)*te+he*.21*te,.19*n(m*te))},1,1),e!==942){j(ie,0,2.18,0,4.32,.42);let pe=$(ie,1.56,!1);R(te=>{pe.position.y=3.12+.09*n(2.4*te)})}P()}function ge(K,pe,te,J,re,he=.43){if(d||t.loop||t.shieldMode==="still")return;let de=(a==="quake"||a==="crack")&&te<1||a==="meteor",me=r(new Fe.PlaneGeometry(re,re),`
      float age=contactAge;
      float theta=atan(p.y,p.x+.00001);
      float noiseS=mist(6.6*p+vec2(age*1.6,variation));
      float front=r-.82*sqrt(age)+.094*(noiseS-.51);
      float edge=ink(front,.018+.017*noiseS);
      float fine=ink(front+.061+.015*noiseS,.007);
      float shell=exp(-abs(front)*8.);
      float rays=pow(.5+.5*cos(theta*27.+noiseS*8.6),13.);
      float core=exp(-5.4*r)*pow(1.-age,3.)*2.7;
      float cloud=.37*shell*(noiseS+.71*rays);
      a=(edge*.54+fine*.36+cloud+core)*(1.-age)*(1.-smoothstep(.74,1.,r));
      col=hue(.47+.41*edge+.25*rays+.56*core);
      ${W?`
      float debris=vein(p*13.4+noiseS*2.1,19.)*shell;
      a+=debris*.45*(1.-age)*(1.-smoothstep(.74,1.,r));
      col=plasma(.38+.41*edge+.38*debris+.4*cloud+.41*core);
      `:""}
    `,ie,6,de?"":`
      mv=modelViewMatrix*vec4(0.,0.,0.,1.);
      mv.xy+=position.xy*length(modelViewMatrix[0].xyz);
    `,"",{contactAge:D(0)});me.material.blending=Fe.AdditiveBlending,me.position.set(pe,de?.063:te,J),de&&(me.rotation.x=-m*.5),a==="slash"&&g(me,e===251?.26:.53),me.frustumCulled=!1,R(ve=>{let xe=(ve-K*(t.duration||1))/he;me.visible=xe>=0&&xe<1,me.material.uniforms.contactAge.value=F(xe)})}function we(){wn({recipe:t,draw:r,glint:j,child:Z,pool:P,push:R,root:ie,filaments:C,detail:E,opacity:g,hash:k}),e===667&&Q("clock")}function Me(){let K=a==="quake",pe=b(100,278,658,960),te=Z();pe&&(te.rotation.x=m*.41,te.position.y=2.36);let J=b(551,466)?2:5+f%4;if(q(2*J,14,(he,de,me,ve,xe,be,Se)=>{let Ae=he>=J,je=he%J,Be=O(me,3.66,.25),Ie=z(Be*4),Ce=je*A/J+.5*k(je+7),$e=Ae?.43+.57*de:de,Le=Ae?.57*de:0,De=(k((Ae&&Se?he:je)*65+((Ae?6:0)+Se))-.5)*.55*n($e*m),Qe=(1.72+.65*k(je))*$e,gt=(1-$e)*(.088+.065*k(he))*(Ae?.65:1);be(Qe*h(Ce+Le+De),.041+.01*n(me+2*je),Qe*n(Ce+Le+De),gt,z((Ie-$e)*9)*(1-z((Be-.8)*5)))},1,2,te),W){let he=Y(5.73,`
        float open=smoothstep(.07,.38,fract(tm/3.66+.25));
        float keep=1.-smoothstep(.84,1.,fract(tm/3.66+.25));
        float m=vapor(p*9.+variation);
        float split=vein(p*6.2+1.25*m,45.);
        float rough=vein(p*17.+.5*m,57.);
        float grains=noise2d(p*129.);
        float fault=(split+.47*rough)*smoothstep(.21,.56,m);
        a=(fault+.29*m)*keep*(1.-smoothstep(.022,.94*open+.06,r));
        col=mix(vec3(.01,.008,.006),plasma(.35+.37*m+grains*.26),max(.01,fault));
      `,te,1);he.rotation.x=-m/2,he.position.y=.02,d||L(te,0,175)}else d||L(te,0,90);let re=j(te,0,.14,0,2.8,.7);if(R(he=>{g(re,.35+.55*z(O(he,3.66,.25)*4)*(1-z((O(he,3.66,.25)-.72)*4)))}),!d&&!pe&&K&&V(2,2.48,2.36),K){let he=Math.max(9,Math.round((W?115:40)*p)),de=new Fe.DodecahedronGeometry(1,W&&E?1:0);if(W){let xe=de.attributes.position;for(let be=0;be<xe.count;be++){let Se=xe.getX(be),Ae=xe.getY(be),je=xe.getZ(be),Be=.86+.19*n(7.31*Se-4.3*Ae+6.84*je);xe.setXYZ(be,Se*Be,Ae*Be,je*Be)}de.computeVertexNormals()}let me=new Fe.InstancedMesh(de,new Fe.MeshStandardMaterial({color:o[0],flatShading:!0,roughness:.83}),he),ve=new Fe.Object3D;for(let xe=0;xe<he;++xe)me.setColorAt(xe,new Fe.Color(o[0]).lerp(new Fe.Color(o[2]),k(xe)*.5));me.material.color.set(16777215),me.frustumCulled=!1,ie.add(me),R((xe,be,Se)=>{for(let Ae=0;Ae<he;++Ae){let je=A*Ae/he+xe*.06,Be=.51+k(Ae)*1.52,Ie=O(xe,1.73,k(Ae+22)),Ce=4*Ie*(1-Ie),$e=W?.019+.38*v(k(Ae+4),4):.11+.29*k(Ae+4);ve.position.set(Be*h(je)+be*.029*Ce,Ce*(1.22+1.94*k(Ae+5))-.31,Be*n(je)+Se*.029*Ce),ve.rotation.set(Ae+xe,Ie*3,2*xe+Ae),ve.scale.set($e*.8,$e,$e*.86),ve.updateMatrix(),me.setMatrixAt(Ae,ve.matrix)}me.instanceMatrix.needsUpdate=!0})}}function Te(){let K=b(502,503,504,517,524,550,283,538,543),pe=b(518,541,542),te=d?1:b(504,510,528,958)?4:2,J=te*(d?3:6),re=E?32:16,he=new Float32Array(te*(re+1)*3),de=(ve,xe,be)=>k(ve*169+xe*253+be*31)-.5,me=j(ie,K?2.36:0,pe?.14:K?2.06:.31,0,3.8,.78);R((ve,xe,be)=>{let Se=Math.floor(ve*7);g(me,.36+.56*k(Se+8));for(let Ae=0,je=0;Ae<te;++Ae){let Be=A*Ae/te+n(ve*.72);for(let Ie=0;Ie<=re;++Ie){let Ce=Ie/re,$e=n(m*Ce)*c,Le=(de(Ae,Ie,Se)*.83+.44*n(9*Ce+Se+Ae))*$e,De=(de(Ae+2,Ie,Se)*.94+.34*h(9*Ce+Se+Ae))*$e,Qe=(Ae===0?0:1.55)*(e===528?1:Ce);he[je++]=K?5.4*(Ce-.5):Le+Qe*h(Be)+xe*.046*Ce,he[je++]=pe?.12+.06*w(Le):K?2.12+Le+.36*Ae:5.63*Ce,he[je++]=Qe*n(Be)+De+be*.052*Ce+(pe?5.1*(Ce-.5):0)}}}),q(J,re,(ve,xe,be,Se,Ae,je,Be)=>{let Ie=ve%te,Ce=Math.floor(ve/te),$e=Math.floor(be*7),Le=(Ie*(re+1)+(Ce?2+Math.floor(k(ve+$e)*(re-5)):Be))*3,De=ve*2.7+$e,Qe=Ce?xe*(.65+1.36*k(ve+$e)):0,gt=h(De)*Qe+(Ce?.5*de(ve,Be,$e)*c*n(m*xe):0),$t=n(De)*Qe+(Ce?.7*de(ve+8,Be,$e)*c*n(m*xe):0),Xe=(Ce?.073*(1-xe):Ie===0?.207:.126)*(.88+.43*k(Be+$e+2));je(he[Le]+gt,he[Le+1]-(pe?0:Qe*.66),he[Le+2]+$t,Xe,(.58+.39*k($e+ve))*(Ce?1-xe*.65:1))},d?.69:1),!K&&!d&&V(2,2.52,1.94)}function qe(){let K=b(256,267,964),pe=e===294,te=b(254,255,261,264,296,299),J=b(257,291,389),re=b(253,259,290),he=e===964?16:pe||e===255?3:K?2:1,de=b(258,259,260)?1.74:1.28+k(22)*.39,me=Z();me.position.y=2.27,me.rotation.x=J?.12:pe?.09:.26;let ve=he===1&&e!==951?N():null,xe=b(951,252,268,278)?1.22:pe?.61:e===964?.39:1,be=b(262,426,481,512,565,602),Se=J||e===265,Ae=Ie=>e===964?Ie*1.168:re?1.39:pe?.84:K?Ie?-.76:.76:be?.14:.39+k(15)*.27;if(C({parent:me,path:vn,count:(e===964?2:E?5:3)*he,knots:E?94:60,solids:he,spray:e===964?860:495,age:.61,speed:be?1.14:2.26,data:Ie=>{let Ce=Ie%he,$e=Math.floor(Ie/he);return[Ae(Ce),e===964?.164*(Ce%5)+.011*Math.floor(Ce/5):pe?.04*Ce:.164*Ce,$e,k(Ie+76),Ce,0,0,0]},specs:{period:de,looping:+!!t.loop,thrust:+te,claws:+pe,loopArc:+Se,whip:+be,storm:+(e===964),crescent:+(e===268),thickness:xe,heightStep:0}}),ve){let Ie=Ae(0),Ce=new Fe.Vector3,$e=(Le,De,Qe,gt)=>{let $t=z(Le/.56),Xe=(-.82+$t*1.68-De*.91)*m,Ee=n(Xe)*2.58,ot=h(Xe)*2.58,Ze=0;te&&(Ee=6.28*($t-.5)-De*2.83,Ze=.09*n(De*6),ot=.49*n(Qe*5+De)),be&&(Ee=($t-.49)*2.1+2.67-5.73*De,ot=.67*n(De*10-Qe*5),Ze=1.17*n(De*8.15-Qe*6.6)*n(2.84*De)),e===268&&(Ee=n((.5-De)*2.73)*2.36,Ze=h((.5-De)*2.73)*2.53-1.6,ot=3-5.4*z((Le-.32)/.68)),Se?gt.set(Ee,.27*n(Xe*2),ot):gt.set(Ee*h(Ie)-Ze*n(Ie),Ee*n(Ie)+Ze*h(Ie),ot),gt.applyQuaternion(me.quaternion).add(me.position)};R(Le=>{let De=t.loop?O(Le,de,.271):Le/de+.271;$e(De,0,Le,ve.point),$e(De,.01,Le,Ce),ve.back.copy(Ce).sub(ve.point).normalize(),ve.strength=z((De-.035)/.195)*(1-z((De-.54)/.54))*.76})}let Be=j(me,0,0,.2,3.72,.69);if(W&&ve){let Ie=j(ie,0,0,0,2.1,1.3);R(Ce=>{Ie.position.copy(ve.point),g(Ie,ve.strength*(.82+.17*n(Ce*16.1)))})}R(Ie=>{g(Be,v(n(m*O(Ie,de,.12)),8))})}function Pe(K,pe=!1){return qn(r,K,e,E,pe)}function Ve(){let K=b(291,354,443,549,717,731,953,959),pe=a==="meteor",te=e>=351&&e<=370||b(374,390,391,393,395,771),J=b(82,364,368,410,443,492,555,662,953),re=J?Math.max(3,Math.round(9*p)):b(404,452,635,652,990)?e===652?10:4:1,he=pe?1.39+k(23):2.32+k(47)*.44,de=K?J?.53:b(959,549,717,731)?1.21:.91:(J?.37:1)*(te?1.05:b(372,373,411,464)?.82:.57),me=Array.from({length:re},()=>new Fe.Object3D),ve=me[0],xe=[];if(K)Pe(ve,b(549,717));else if(te)Tn(r,ve,e,E);else{let Xe=le(ve,b(403,635,511)?.57:.87,{black:b(751,372,371)?1:0});b(403,451,511,635,651)&&(Xe.scale.x=1.84)}if(re>1)for(let Xe of[...ve.children]){Xe.updateMatrix();let Ee=new Fe.InstancedMesh(Xe.geometry,Xe.material,re);Ee.renderOrder=Xe.renderOrder,Ee.frustumCulled=!1,Ee.instanceMatrix.setUsage(Fe.DynamicDrawUsage),ie.add(Ee),ve.remove(Xe),xe.push({mesh:Ee,local:Xe.matrix})}ie.add(ve);let be=j(ve,te?.33:0,0,0,te?1.38:3.58,te?.23:.51),Se=re===1?N():null;Se&&a==="projectile"&&!d&&(ve.name="Flight anchor");let Ae=b(378,392,484,686),je=e===953?-3.8:e===731?2.36:b(492,368)||K?.08:1.95,Be=new Fe.Matrix4;function Ie(Xe,Ee,ot,Ze,Ge){if(pe){let Ke=J?k(Xe)*3.9-1.95:0,yt=6.1+k(Xe+4)*.68;Ge.set(Ke+(Ee-.9)*je+ot*Ee*.091,yt*(1-Ee),Ze*Ee*.105+(J?3.4*k(Xe+93)-1.7:0)),e===443&&Ge.set(1.75*h(Xe*A/re),yt*(1-Ee),1.75*n(Xe*A/re))}else{let Ke=Ae?w(n(A*Ee*1.5))*(2.99-.89*Ee)-.9:n(m*Ee)*(1.12+.55*k(Xe+7)),yt=re>1?(k(Xe+8)-.5)*2.21:0;Ge.set((Ee-.5)*6.92,1.31+yt+Ke+.018*ot*Ee,.41*n(A*Ee)+Ze*Ee*.11+yt*.55)}}let Ce=new Fe.Vector3,$e=!!(t.loop||re>1||d),Le=pe?.41:b(361,380,401,403,511,530,554,582,601,774)?.42:.79,De=pe?.88:.89,Qe=(Xe,Ee)=>{if($e)return O(Ee,he,.47+Xe*(e===443?.021:.61803));let ot=Ee/he;if(Ae)return ot<.19666667?ot/.59:ot<.86333333?1/3+(ot-.19666667)*.5:2/3+(ot-.86333333)/.41;let Ze=F(ot/Le);return(Ze*.82+.18*Ze*Ze)*De+M(ot-Le,0)*1.3},gt=new Fe.Vector3(1,0,0);if(R((Xe,Ee,ot)=>{for(let Ze=0;Ze<re;Ze++){let Ge=Qe(Ze,Xe);if(Ie(Ze,Ge,Ee,ot,me[Ze].position),Ie(Ze,Ge+.001,Ee,ot,Ce),Ce.sub(me[Ze].position),me[Ze].quaternion.setFromUnitVectors(gt,Ce.normalize()),me[Ze].scale.setScalar(de*(.001+z(Ge*7)*(1-z((Ge-.83)*5.99)))),Se&&(Se.point.copy(me[Ze].position),Se.back.copy(Ce).normalize().negate(),Se.strength=me[Ze].scale.x*(te?.85:1.55)),re>1){me[Ze].updateMatrix();for(let Ke of xe)Ke.mesh.setMatrixAt(Ze,Be.multiplyMatrices(me[Ze].matrix,Ke.local))}}for(let Ze of xe)Ze.mesh.instanceMatrix.needsUpdate=!0;g(be,.84+.11*n(Xe*11))}),C({path:gn,count:re*(E?J?4:7:3),spray:J?550:330,age:pe?.43:.76,speed:pe?2.36:.83,knots:52,specs:{period:he,gravity:+pe,lean:je,tipSize:de,bodyWidth:te?.21:K?.39:.89,circle:+(e===443),contact:Le,recycle:+$e,rebound:+Ae,distanceAtHit:De,tailLife:te?.58:.54,shaft:+te},data:Xe=>{let Ee=Xe%re,ot=Math.floor(Xe/re),Ze=pe?6.1+k(Ee+4)*.68:1.12+.55*k(Ee+7),Ge=pe?J?k(Ee)*3.9-1.95:0:re>1?(k(Ee+8)-.5)*2.21:0,Ke=e===443?1.75*h(Ee*A/re):Ge,yt=e===443?1.75*n(Ee*A/re):J?3.4*k(Ee+93)-1.7:0;return[Ee*(e===443?.021:.61803),Ze,Ke,yt,ot,k(Xe+3),k(Xe+6),0]}}),(W||l==="natural")&&pe&&re===1){let Xe=Z(),Ee=j(Xe,0,.36,0,6.7,1.17);V(2,2.9,he,!1,Xe);let ot=q(Math.round(31*p),14,(Ze,Ge,Ke,yt,Dt,jt)=>{let Rt=$e?S(Qe(0,Ke)+.12):F(Ke/he-Le),Yt=F(2.72*Rt-.26*Ge),aa=k(Ze+19)*A,Lt=(.69+k(Ze+41)*1.69)*T(Yt),ra=.07+Yt*(1-Yt)*(1.37+k(Ze+67)*5.3);jt(h(aa)*Lt+yt*.041*Yt,ra,n(aa)*Lt+Dt*.041*Yt,.105*(1-Ge)*n(m*Yt),1-Yt)},1,0,Xe);R((Ze,Ge,Ke)=>{let yt=$e?S(Qe(0,Ze)+.12):F(Ze/he-Le);Ie(0,.92,Ge,Ke,Xe.position),Xe.position.y=.02,Xe.visible=($e||Ze/he>=Le)&&yt<.57,ot.visible=yt<.48,g(Ee,v(1-yt,9)*1.33);let Dt=Xe.children[1],jt=Xe.children[2];for(let Rt=0;Rt<2;++Rt){let Yt=F(yt*1.8-Rt*.158);(Rt?jt:Dt).scale.setScalar(.03+T(Yt)),g(Rt?jt:Dt,n(m*Yt))}})}else pe&&!J&&V(1,2.65,he)}function _e(){if(b(254,255,261,296)){qe();return}if(b(356,391)){Ve();return}if(b(280,281)){let J=Z();Pe(J);let re=N();C({parent:J,path:`
          vec4 evaluatePath(float t,float v,out float light) {
            float q=fract(t*.47+strand.y);
            float a=strand.x+v*5.87+q*6.28;
            float radius=.17+.12*bell(v)+.051*sin(7.*v-t+strand.x);
            vec3 p=vec3(-1.56+1.87*v,radius*cos(a),radius*sin(a));
            light=bell(q)*(.43+.41*strand.w);
            return vec4(p,bell(v)*.09);
          }`,count:8,data:de=>[de*A/8,k(de+1),k(de+3),k(de+66)],spray:190,age:.78,speed:.42,knots:40});let he=j(J,.37,0,0,1.43,.57);R(de=>{J.position.set(.9,3.8+.14*n(de*1.6),.21),J.rotation.z=.93,J.rotation.x=.38*n(1.7*de),J.scale.setScalar(1.56),re.point.set(-1.17,0,0).applyQuaternion(J.quaternion).add(J.position),re.back.set(1,0,0).applyQuaternion(J.quaternion),re.strength=.72,g(he,.39+.28*n(3.21*de))}),P(4.01);return}if(e===970){zn({draw:r,filaments:C,root:ie,push:R,recipe:t});return}let K=b(426,481,602,616,678,695,754,835,886,887),pe=b(29,31,32,35,43,166,432,455,493,697,769,993),te=Math.max(2,Math.round(5*p));C({path:xn,count:te,knots:78,spray:218,age:.85,speed:.58,data:J=>[J*A/te,k(J+177),J,k(J+12)],specs:{period:t.duration||2,looping:+!!t.loop,grounded:+pe,arched:+K,reversePath:+b(616,678,754,670,987)}})}function We(){let K=28+Math.round(10*p),pe=new Fe.TorusGeometry(.098,.027,6,13),te=new Fe.MeshBasicMaterial({color:o[1]}),J=new Fe.InstancedMesh(pe,te,K),re=new Fe.Object3D;J.frustumCulled=!1,ie.add(J);let he=new Fe.Color(o[2]),de=new Fe.Color(o[1]);J.setColorAt(0,he),te.color.set(16777215);function me(Se,Ae,je,Be,Ie){let Ce=Se*9.17+Ae*1.18;return Ie.set(1.51*h(Ce)+je*.061*Se,.58+3.1*Se+.27*n(Ce+1.23),1.51*n(Ce)+Be*.086*Se)}let ve=new Fe.Vector3,xe=new Fe.Vector3,be=new Fe.Color;R((Se,Ae,je)=>{for(let Be=0;Be<K;++Be){let Ie=Be/K;me(Ie,Se,Ae,je,re.position),me(Ie+1/K,Se,Ae,je,ve),xe.copy(ve).sub(re.position),re.lookAt(ve),re.rotateY(m/2),Be%2&&re.rotateX(m/2),re.scale.set(xe.length()*6.85,1.21,1.07),re.updateMatrix(),J.setMatrixAt(Be,re.matrix),J.setColorAt(Be,be.copy(de).lerp(he,v(.5+.5*n(Be*.64-Se*3.1),4)))}J.instanceMatrix.needsUpdate=J.instanceColor.needsUpdate=!0}),P()}function ze(){let K=a==="vines",pe=a==="wall",te=b(568,569,594,600,753),J=e===478&&!d,re=e===457&&!d,he=b(589,750)&&!d,de=J?Math.max(14,Math.round(13+11*p)):Math.max(5,Math.round((K?7:pe?17:14)*(.43+.61*p))),me=[],ve=[],xe=[],be=J?E?16:10:E?K?12:14:8,Se=W&&pe&&b(407,438),Ae=W&&pe&&b(683,824,834,896),je=W&&b(231,552,553,566,585,597,772);for(let Ce=0;Ce<de;Ce++){let $e=Ce*2.39996,De=(pe?.33:1.55)*T(Ce/de),Qe=Ce===0&&!pe?4.18:(pe?2.45:.95)+x()*(pe?.85:2.33),gt=(K?.14:pe?.36:Ce?.43:.78)*(.76+.46*x())*(W?K?.76:pe?1.18:.82:1),$t=W?k(Ce*147+31)-.5:0,Xe=pe?4.2*(Ce/(de-1)-.5):h($e)*De,Ee=n($e)*De,ot=(Ge,Ke,yt)=>{if(J){let Lt=Ce/de,ra=Lt**.75,Ot=v(M(1e-5,n(m*Ge)),.74),Za=(.43+.4*ra)*Ot,La=$e+.29*Ge,wo=Za*h(Ke),Bo=n(Ke)*Za*.29+.19*Ot*w(h(Ke)),Vs=(.12+2.63*ra)*Ge**1.41+Bo,Hn=.16+(4.5-2.67*ra)*Ge+.61*n(m*Ge)*(1-1.8*ra)+.17*Bo;return[Vs*h(La)-wo*n(La),Hn,Vs*n(La)+wo*h(La)]}if(re){let Lt=1.89+.31*n(m*Ge)-.71*Ge*Ge*Ge,ra=Ce*A/de+.11*n(m*Ge);return[Lt*h(ra)+yt*h(Ke),Qe*Ge-.012,Lt*n(ra)+yt*n(Ke)]}if(he){let Lt=Ce===0,ra=Lt?0:.88+Ge*.63,Ot=yt*(Lt?1.27:.66);return[ra*h($e)+Ot*h(Ke),Ge*Qe*(Lt?1.1:.51)-.012,ra*n($e)+Ot*n(Ke)]}let Dt=te?2.4:5.86,jt=Xe+(K?(.43+.14*Ce/de)*(h($e+Ge*Dt)-h($e)):Xe*.41*Ge),Rt=Ee+(K?.5*(n($e+Ge*Dt)-n($e+1)):Ee*.5*Ge),Yt=W?K?.15*n(Ge*10+$e)*n(2.95*Ge):$t*Ge*.71:0,aa=W?1+.117*n(Ke*2+$e):1;return[jt+Yt+h(Ke)*yt*aa,Qe*Ge-.012,Rt+n(Ke)*yt*aa+Yt*.51]},Ze=J?E?31:16:Se||Ae?24:K?W?39:24:8;for(let Ge=0;Ge<=Ze;++Ge){let Ke=J||K||Ae||Se?Ge/Ze:[0,.084,.162,.52,.694,.754,.802,.953,1][Ge],yt=gt*(Se||Ae?1-.86*Ke**2:K?1-Ke*Ke:[.82,.97,1,.952,.9,.855,.711,.207,.007][Ge]),Dt=me.length/3;for(let jt=0;jt<be;jt++){let Rt=A*jt/be+$e,Yt=W&&!J&&!K&&!Se&&!Ae&&Ge>0&&Ge<8?.031*(k(Ce*235+Ge*21+jt*3)-.5):0;if(me.push(...ot(Ke+Yt,Rt,yt)),ve.push(Ce/de,Ke),!Ge)continue;let aa=Dt+jt,Lt=Dt+(jt+1)%be;xe.push(aa-be,aa,Lt,Lt,Lt-be,aa-be)}}if(K&&W){let Ge=b(568,594,600,644,753,779,798)?10:29;for(let Ke=0;Ke<Ge;Ke++){let yt=.1+.82*k(Ke*7+Ce*83),Dt=$e+2.39996*Ke,jt=ot(yt,Dt,0),Rt=(.29+k(Ce+Ke*97)*.37)*(Ge===10?.72:1),Yt=k(Ce+92*Ke)*.68-.14;for(let aa=0;aa<=10;aa++){let Lt=aa/10,ra=v(M(0,n(m*Lt)),.87)*(.27+.029*(aa%2)),Ot=me.length/3;for(let Za=-1;Za<=1;++Za){let La=Za*ra,wo=Lt+.033*n(Dt*3+Lt*6),Bo=.44*n(Lt*2.7)+Lt*Yt-w(La)*.39;me.push(jt[0]+Rt*(wo*h(Dt)-La*n(Dt)),jt[1]+Rt*Bo,jt[2]+Rt*(wo*n(Dt)+La*h(Dt))),ve.push(2+Za*.5,Lt)}aa>0&&xe.push(Ot-3,Ot,Ot-2,Ot-2,Ot,Ot+1,Ot-2,Ot+1,Ot-1,Ot-1,Ot+1,Ot+2)}}}else if(K)for(let Ge=0;Ge<12;Ge++){let Ke=.19+.78*x(),yt=$e+2.42*Ge,Dt=.34+x()*.29,jt=me.length/3,Rt=ot(Ke,yt,0);me.push(...Rt,...ot(Ke+.06,yt-.58,Dt*.57),...ot(Ke+.1,yt,Dt),...ot(Ke+.036,yt+.66,Dt*.55)),ve.push(Ce/de,.3,Ce/de,.61,Ce/de,.97,Ce/de,.46),xe.push(jt,jt+1,jt+3,jt+3,jt+1,jt+2)}}let Be=new Fe.BufferGeometry;Be.setIndex(xe),Be.setAttribute("position",new Fe.Float32BufferAttribute(me,3)),Be.setAttribute("uv",new Fe.Float32BufferAttribute(ve,2)),Be.computeVertexNormals();let Ie=r(Be,`
      vec3 face=normalize(cross(dFdx(ve),dFdy(ve)));
      vec3 smoothN=normalize(vn);
      face=normalize(mix(face,sign(dot(face,smoothN))*smoothN,${J?".84":K?".56":".42"}));
      float facet=dot(face,normalize(vec3(-.44,.63,.61)));
      float ray=pow(max(0.,facet),12.);
      float stripe=sin(vp.y*4.-tm*2.6+uv0.x)*.5+.5;
      float seam=pow(stripe,11.)*.18;
      float luma=.13+uv0.y*.5+facet*.23+seam+.065*sin(uv0.x*27.);
      col=hue(luma)+c2*ray*.43;
      col+=c2*.17*pow(1.-abs(dot(face,normalize(ve))),6.);
${W?`
      vec2 stone=vec2(vp.x+.66*vp.z,vp.y-.34*vp.z);
      float noiseStone=vapor(stone*5.);
      float sediment=vapor(vec2(vp.x+vp.z*.64,vp.y*.19)*27.);
      float grain=noise2d(stone*159.);
      float edge=pow(1.-sat(abs(dot(face,normalize(ve)))),3.);
      if(vine>.5){
        float bark=vein(stone*vec2(19.,2.8)+noiseStone,15.);
        if(uv0.x>1.){
          vec2 uv=vec2((uv0.x-2.)*2.,uv0.y);
          float center=ink(uv.x,.044);
          float veinlets=ink(fract(uv.y*9.-abs(uv.x)*.62+noiseStone*.08)-.5,.041);
          float top=sat(.36*facet+.34*noiseStone+.41*uv.y);
          vec3 diffuse=mix(c0*.33,c1,top);
          col=diffuse*(.14+.62*sat(facet)+.14*grain);
          col+=c2*(.04*veinlets+.16*center+.15*edge)*top;
        }else{
          col=mix(vec3(.021,.013,.008),c0,.14+.43*sediment)*(.62+.37*facet);
          col+=plasma(.59)*bark*.28*seam;
        }
      }else if(molten>.5||energy>.5){
        float coil=vapor(stone*vec2(3.1,1.9)-vec2(.21,tm*2.4));
        float jets=vapor(stone*vec2(8.,3.2)+2.3*coil-vec2(.31,tm*4.6));
        float hot=sat(.74-uv0.y*.72+.29*coil+.71*(jets-.55));
        col=plasma(hot+.1*jets);
        a=smoothstep(.11,.68,hot)*(.57+.41*jets)*(1.-smoothstep(.72,1.,uv0.y));
      }else if(hardened>.5){
        float fissure=vein(stone*2.+.47*noiseStone,43.);
        vec3 base=mix(c0*.53,c1*.39,sediment);
        col=base*sat(.28+.4*facet+.36*noiseStone)*(.4+.56*grain);
        col+=plasma(.56)*fissure*.28*stripe+c2*pow(max(facet,0.),22.)*.28;
      }else{
        // Grazing light and internal faults use different normal frames.
        vec3 reflection=reflect(-normalize(ve),face);
        vec3 planeLight=normalize(vec3(-.2,.89,.26));
        float highlight=pow(sat(dot(normalize(planeLight+normalize(ve)),face)),42.);
        float caustic=vein(stone*2.58+.21*reflection.xy+.26*noiseStone,51.);
        float crack=vein((stone+.21*reflection.xy)*vec2(9.,6.)+.51*noiseStone,68.);
        float bubble=pow(grain,21.)*smoothstep(.45,.86,sediment);
        float sub=pow(sat(.12+.46*uv0.y+.4*sediment+.19*noiseStone),2.);
        vec3 refraction=mix(c0*.32,c1,sat(.16+.51*sub+.23*reflection.y));
        vec3 reflectance=mix(vec3(.027,.038,.045),c2,smoothstep(.0,.42,reflection.y));
        col=mix(refraction*(.39+sub),reflectance,.16+.49*edge);
        col+=c2*(bubble*.28+pow(edge,3.)*1.41+caustic*.44+crack*.27+highlight*1.43);
        col+=c1*seam*(sediment+noiseStone)*.61;
        // An internal layer behind the surface normal. View-dependent
        // parallax prevents the faults looking painted onto the facet.
        vec2 shift=reflection.xy*.32*(1.-edge);
        float strata=mist(stone*1.77+shift*2.7+.13*noiseStone);
        float sheet=exp(-abs(strata-.54)*38.);
        float layer=mist(stone*4.32-shift+vec2(.13*strata,tm*.067));
        float taper=smoothstep(.03,.61,uv0.y);
        float sparkle=smoothstep(.68,.91,layer);
        col*=.52+.42*strata+.23*taper;
        col+=c1*(.32*sheet+.67*sparkle+.16*seam)*taper;
        col+=c2*.43*pow(sat(uv0.y),6.);
        ${J?`
          float sheen=pow(.5+.5*cos(uv0.y*11.-tm*2.7+uv0.x*5.),7.);
          float basal=.54*(1.-smoothstep(.07,.53,uv0.y));
          vec3 gel=mix(c0*.33,c1,.21+.56*uv0.y);
          col=mix(col,gel*(.38+.63*layer),.39);
          col+=c2*(basal+.22*sheen*strata+.73*pow(edge,3.3));
        `:""}
      }
`:""}
    `,ie,2,`
      float cycle=fract(tm*.18+.24);
      float open=smoothstep(.04,.31,cycle-uv.x*.102)*(1.-smoothstep(.76,1.,cycle));
      ${W?`
        open=smoothstep(.015,.23,cycle-min(1.,uv.x)*.061)*(1.-smoothstep(.84,1.,cycle));
        if(uv.x>1.)vp.xz+=.031*(uv.y*uv.y)*sin(uv.y*4.+tm*4.+position.yx);
      `:""}
      ${W?`
        if(molten>.5||energy>.5){
          float amp=position.y*.29;
          float lift=sin(uv.x*73.9-tm*2.7);
          vp.y*=.87+.22*lift;
          vp.x+=.12*amp*sin(uv.y*8.+uv.x*84.-tm*6.)+.18*amp*sin(uv.y*5.-tm*3.);
          vp.z+=.13*amp*cos(uv.y*12.+uv.x*21.-tm*5.);
          vp.xz+=wind*amp*amp*.18;
          open=.91+.19*sin(tm*3.1+uv.x*14.);
        }
      `:""}
      ${J?`
        float unfurl=smoothstep(.03,.47,tm/${(t.duration||5).toFixed(5)}+.15*uv.x);
        vp.xz*=.23+.77*unfurl;
        vp.y+=.49*(1.-unfurl)*uv.y;
        open=smoothstep(-.02,.16,tm/${(t.duration||5).toFixed(5)}-.09*uv.x);
        open*=1.-smoothstep(.75,1.,tm/${(t.duration||5).toFixed(5)});
      `:""}
      vp.y*=open;
      vp.xz+=wind*vp.y*vp.y*(.0017+vine*.006);
      vp.xz+=turb*vine*.17*sin(vp.y*1.41+position.xz+tm)*vp.y;
      vis=smoothstep(.02,.19,open);
      mv=modelViewMatrix*vec4(vp,1.);
    `,"uniform float vine,molten,energy;",{vine:D(K?1:0),molten:D(Se?1:0),energy:D(Ae?1:0),hardened:D(je?1:0)});if(Ie.material.depthWrite=!(Ae||Se),J||re||he){let $e=Y(J?5.9:re?6.1:4.7,`
        float phi=atan(p.y,p.x+.0001);
        float radial=pow(abs(cos(phi*8.+r*.59)),24.);
        float veins=mist(p*6.+variation+tm*.13);
        float tendril=exp(-abs(r-.67-.12*veins)*29.)*veins;
        float light=(.5*radial+.76*tendril)*smoothstep(.24,.53,r);
        col=mix(c1,c2,sat(.16+.51*veins+.42*light));
        a=(.51*light+.18*veins)*(1.-smoothstep(.67,.97,r));
      `,ie,1);if($e.rotation.x=-m*.5,$e.position.y=.054,$e.material.blending=Fe.AdditiveBlending,J){let Le=j(ie,0,2.88,.18,3.35,.53);R(De=>g(Le,.48*z(De*.93)*(.54+.46*n(De*3.21))))}}if(W){L(ie,0,K?195:325);let Ce=j(ie,0,.49,0,4.2,.34);R($e=>g(Ce,.32+.15*n($e*4.6)))}P(4.47)}function ke(){let K=a==="flag",pe=a==="rainbow",te=pe&&e===80?2:a==="aurora"?3:1;if(K){let J=new Fe.Mesh(new Fe.CylinderGeometry(.051,.086,4.76,9),new Fe.MeshStandardMaterial({color:6832158}));J.position.set(-1.59,2.38,0),ie.add(J);let re=new Fe.Mesh(new Fe.OctahedronGeometry(.15),new Fe.MeshStandardMaterial({color:16767352}));re.position.set(-1.59,4.77,0),ie.add(re)}for(let J=0;J<te;J++){let re=r(new Fe.PlaneGeometry(1,1,86,18),`
        float x=uv0.x, y=uv0.y;
        if(fabricMode<.5){
          float v=.21+.13*cos(p.x*11.+tm*4.)+.24*y;
          float edge=step(.94,abs(p.y))+step(.964,abs(p.x));
          vec2 b=p*vec2(1.33,1.);
          float emblem=ink(abs(b.x)+abs(b.y)-.54,.034)+ink(length(b)-.29,.025);
          col=hue(v+.62*sat(edge+emblem));
          a=1.;
          if(torn>.1) a*=step(x,.94+.15*noise2d(vec2(y*31.,variation)));
${W?`
          float grime=vapor(p*4.+variation);
          float grain=noise2d(uv0*187.);
          float warp=vapor(vec2(x*19.,y*3.1)+variation);
          float relief=.61+.34*sin(p.x*11.+tm*4.+warp);
          float braid=ink(abs(p.y)-.876,.009)*step(.46,fract(x*120.));
          float edgeFade=1.-smoothstep(.74,.97,x);
          col=mix(c0*.17,c1*.77,sat(.3+grime-.41*warp))*relief*(.56+.38*grain);
          col+=c2*(.57*emblem+.13*sat(edge)+.49*braid)*(.32+.68*warp);
          a*=step(.28,warp+edgeFade);
`:""}
        }else if(fabricMode<1.5){
          vec3 rainbow=.5+.5*cos((y*.81+vec3(.21,-.12,-.45))*tau);
          col=mix(pow(rainbow,vec3(2.2)),c1,.19)+.05;
          a=(1.-pow(abs(p.y),7.))*.81*smoothstep(.0,.13,x)*smoothstep(.0,.13,1.-x);
${W?`
          float grain=vapor(vec2(x*15.,y*3.)+vec2(tm*.15,0.));
          a*=pow(1.-abs(p.y),1.23)*(.22+.53*grain);
          col=mix(col,vec3(.78),.18);
`:""}
        }else{
          float wave=mist(vec2(x*17.+tm,y*1.3));
          float veil=pow(1.-y,1.8);
          float lines=pow(noise2d(vec2(x*155.,tm*1.6)),4.);
          col=hue(.12+.37*veil+.6*wave+.15*cos(x*8.));
          a=(.58+.29*wave+.52*lines)*veil*smoothstep(.0,.05,y)*(1.-pow(abs(p.x),5.));
${W?`
          float glow=vapor(vec2(x*48.+.48*y+tm*.085,y*2.1+tm*.21));
          float particle=noise2d(vec2(x*244.+wave,tm*.37));
          float curtain=pow(glow*particle,1.61);
          float body=exp(-abs(y-.16+.18*glow)*7.);
          col=plasma(.21+.31*wave+.36*curtain+.15*veil+.22*body);
          a*=(.15+.81*curtain+.53*body);
`:""}
        }
      `,ie,2+J,`
        float f=uv.x;
        if(fabricMode<.5){
          float s=sin(11.*f-tm*(2.+.55*length(wind))+uv.y*.7);
          vp.x=-1.59+f*3.47;
          vp.y=2.53+2.01*uv.y+(.16*s-.08)*f;
          vp.z=(wind.y*.09+.39*s)*f;
${W?`
          vp.y+=.087*sin(uv.y*9.+f*4.-tm*5.)*f-.37*f*f/(1.+.43*length(wind));
          vp.z+=.076*cos(uv.y*6.+f*24.-tm*6.)*f+.131*sin(uv.y*7.+f*16.-tm*3.1)*f;
`:""}
        }else if(fabricMode<1.5){
          float theta=(1.-f)*3.14159265;
          float rad=2.35+uv.y*.91+offset*.98;
          vp=vec3(rad*cos(theta),rad*sin(theta)+.16,.22*offset+.11*cos(tm*.7+f*5.));
        }else{
          float theta=f*8.+offset*1.31+tm*.52;
          vp.x=position.x*7.15+wind.x*.16*uv.y;
          vp.y=.53+offset*.51+.58*sin(theta)+3.6*uv.y;
          vp.z=1.28*cos(theta)+.35*sin(2.4*theta)-offset*.48+wind.y*.14*uv.y;
        }
        mv=modelViewMatrix*vec4(vp,1.);
      `,"uniform float fabricMode,offset,torn;",{fabricMode:D(K?0:pe?1:2),offset:D(J),torn:D(e===212?1:0)});re.frustumCulled=!1}d||L(ie,0,K?70:110)}function se(){if(b(427,482,624,687,715,770)){We();return}if(e===193){let te=Y(7.86,`
        vec2 st=p*5.31+wind*.017;
        float z=mist(st*.71+tm*.24);
        st+=.21*turb*vec2(sin(st.y*2.7+tm*1.1),cos(st.x*1.8-tm*.87));
        st+=.23*vec2(z,mist(st.yx*.97+tm*.16));
        vec2 lattice=floor(st),cell=fract(st);
        float nearCell=8.,nextCell=8.;
        for(int x=-1;x<=1;x++){
          for(int y=-1;y<=1;y++){
            vec2 k=vec2(float(x),float(y));
            float a0=hsh(k+lattice);
            float a1=hsh(k+lattice+vec2(27.5,2.7));
            vec2 warp=.5+.38*sin(tau*vec2(a0,a1)+vec2(.71,-.58)*tm);
            float d=length(k-cell+warp);
            nextCell=min(nextCell,max(nearCell,d));
            nearCell=min(nearCell,d);
          }
        }
        float d=nextCell-nearCell;
        float soft=clamp(.42*fwidth(d),.017,.19);
        float caustic=1.-smoothstep(.0,.058+soft,d);
        vec2 axis=rot(tm*.046)*st;
        float secondary=mist(axis*1.46+tm*.13);
        float light=exp(-d*7.)*(.44+.63*secondary)+.56*caustic;
        float ripple=ink(secondary-.49,.017);
        float shine=light*(.67+.12*z+.43*ripple)+.29*ripple;
        a=(.14+.26*z+.61*shine)*(1.-smoothstep(.51,1.,r));
        col=mix(c0*.26,c1,sat(.27+.77*shine));
        col=mix(col,c2,sat(.69*shine))* (.41+1.23*shine);
      `,ie,2);te.rotation.x=-m/2,te.position.y=.059;let J=ne(ie,2.46,4.14,.11);J.material.blending=Fe.AdditiveBlending;return}if(e===664){let te=Z(),J=[[-2.63,1.27,.1],[-1.88,.18,.61],[-1.22,.58,.97],[-.51,.13,.69],[.26,.72,.23],[1.14,1.71,-.37],[1.72,.89,-.62],[2.65,.43,-.29],[.94,-.44,-.16],[1.59,-1.47,.36],[.21,-.93,.36],[-1.01,-1.68,.67],[-1.48,-.64,.18]],re=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[4,6],[6,7],[6,8],[8,9],[8,10],[3,10],[10,11],[11,12],[12,1]];C({parent:te,count:re.length,path:`
          vec4 evaluatePath(float t,float v,out float light){
            vec3 loc=mix(strand.xyz,loomId.xyz,v);
            float hot=exp(-abs(fract(t*.27+strand.w)-v)*14.);
            light=.31+.64*hot;
            return vec4(loc,.024+.021*hot);
          }`,data:ve=>[...J[re[ve][0]],k(ve),...J[re[ve][1]],0],knots:11,spray:E?177:0,speed:.47,age:1.13});let he=Y(7.72,`
        float az=atan(p.y,p.x+.0001);
        float arms=sin(az*3.+r*13.-tm*.39);
        vec2 q=rot(r*1.41-.19*tm)*p;
        float s=mist(q*4.86+variation+.12*tm);
        float grain=mist(q*18.6+s*2.1);
        float veil=pow(sat(.47*s+.41*grain+.31*arms),3.);
        float arc=ink(r-.713,.0021)+ink(r-.749,.0017);
        float gauge=ink(fract(az*21.)-.5,.067)*smoothstep(.69,.71,r)*(1.-smoothstep(.73,.74,r));
        float radial=pow(sat(.5+.5*arms),2.);
        float ring=arc*radial+.46*gauge;
        col=mix(c0*.34,c1,.21+.68*grain)+c2*ring*.36;
        a=(.72*veil+.74*ring+.13*grain)*(1.-smoothstep(.54,.91,r));
      `,te,2);he.position.z=-1.38,he.material.blending=Fe.AdditiveBlending;let de=new Fe.InstancedBufferGeometry().copy(new Fe.PlaneGeometry(1,1));de.instanceCount=J.length,de.setAttribute("starLocation",new Fe.InstancedBufferAttribute(new Float32Array(J.flat()),3));let me=r(de,`
        float hot=exp(-156.*r*r);
        float halo=exp(-8.*r);
        float u=exp(-84.*abs(p.x)-4.5*abs(p.y));
        float v=exp(-116.*abs(p.y)-3.6*abs(p.x));
        float light=hot+halo+.57*u+.74*v;
        col=mix(c1,c2,sat(.13+1.21*light))*(.62+1.83*light);
        a=light*(1.-smoothstep(.66,.93,r));
      `,te,5,`
        float pulse=.5+.5*sin(tm*2.3+starLocation.x*3.93);
        mv=modelViewMatrix*vec4(starLocation,1.);
        mv.xy+=position.xy*(.91+.91*pulse)*length(modelViewMatrix[0].xyz);
      `,"attribute vec3 starLocation;");me.material.blending=Fe.AdditiveBlending,me.frustumCulled=!1,te.position.y=2.48,R(ve=>{te.rotation.y=.35*n(.54*ve)});return}let K=b(388,508,687,843),pe=r(new Fe.PlaneGeometry(4.6,4.6,45,45),`
      float phi=atan(p.y,p.x+.00001)*1.909859;
      float d=(fract(phi+.5)-.5);
      float lines=ink(d*max(.1,r),.008);
      float silk=ink(fract(r*9.-d*d+.5)-.5,.037);
      if(net>.1){
        vec2 mesh=fract(p*5.)-.5;
        silk=ink(mesh.x,.04);
        lines=ink(mesh.y,.04);
      }
      float glitter=pow(.5+.5*sin(p.x*4.+p.y*6.-tm*2.),9.);
      a=sat(lines+silk)*(.62+.37*glitter)*(1.-smoothstep(.93,1.,r));
      col=hue(.65+.35*glitter);
${W?`
      float highlights=pow(vapor(p*11.-tm*.09),9.);
      float beads=length(vec2(d*.35,fract(r*9.+.5)-.5));
      float pearl=exp(-beads*26.)*smoothstep(.24,.74,glitter);
      float dew=exp(-beads*72.)*smoothstep(.52,.89,glitter);
      float cut=smoothstep(.03,.13,r)*(1.-smoothstep(.83,.97,r));
      a*=.47+.41*mist(p*3.4+.12*tm)+.56*highlights;
      a+=cut*(.72*pearl+.51*dew);
      col=plasma(.32+.41*glitter+highlights+.43*pearl+dew);
`:""}
    `,ie,2,`
      vp.z+=.24*sin(tm*2.+position.x*2.)*cos(position.y*2.+tm)+.021*wind.y;
      vp.x+=.056*wind.x*uv.y;
      mv=modelViewMatrix*vec4(vp,1.);
    `,"",{net:D(K?1:0)});pe.position.y=2.34,pe.rotation.x=-.19,pe.rotation.z=K?.72:.09,d||L(ie,0,85)}switch(a){case"orb":case"eclipse":e===623?Q("heart"):fe();break;case"shield":y();break;case"portal":ue();break;case"runes":case"aura":case"heal":!d&&b(419,433,537,710)?ce():H();break;case"beam":case"laser":I();break;case"nova":case"implosion":we();break;case"bolt":Te();break;case"slash":qe();break;case"projectile":case"meteor":Ve();break;case"trail":e===942?ce():_e();break;case"vines":case"crystals":case"wall":ze();break;case"quake":case"crack":Me();break;case"rainbow":case"aurora":case"flag":ke();break;case"web":se();break}if(!d&&!t.loop&&t.shieldMode!=="still"){if(a==="laser"&&b(608,729)&&ge(.31,2.8,2.5,0,3.39),a==="orb"&&b(515,543)&&ge(.48,0,2.35,.31,4.76),a==="portal"&&e===685&&ge(.32,0,2.26,0,4.21),a==="beam"&&e===409&&ge(.25,0,.25,0,4.53),a==="slash"&&e!==234&&(ge(.096,.05,2.21,2.11,2.78,.26),b(256,267)&&ge(.26,0,2.17,2.11,2.5,.24),e===964&&(ge(.424,0,2.45,2.11,3.17,.23),ge(.752,0,2.24,2.11,3.81,.26))),a==="projectile"&&(b(361,380,401,403,511,530,554,582,601,774)&&ge(.42,2.7,1.31+n(m*.89)*(1.12+.55*k(7)),-.26,3.43),b(378,392,484,686)&&(ge(2/3-.47,1.15,.41,-.35,2.54,.29),ge(1+1/3-.47,-1.15,.41,.35,2.18,.24))),a==="meteor")if(e===443)ge(.326,0,.37,0,5.72,.49);else if(b(652,953))for(let K=0;K<3;K++)ge(S(.41-K*.61803),e===953?k(K)*3.9-1.95:0,.51,0,2.85,.29);else W||ge(.41,0,.42,0,4.51);(a==="quake"||a==="crack"&&!b(196,246,756))&&ge(.803,0,b(100,278,658,960)?2.36:.16,0,a==="quake"?4.35:2.86)}let ye=(K,pe=0,te=0)=>{_.tm.value=K,_.wind.value.set(pe,te);for(let J=0;J<oe.length;J++)oe[J](K,pe,te)};return ae&&(ye.bindLayer=(K,pe)=>{let te={flame:.57,smoke:.56,sparks:.61,motes:.64,stars:.57,bolt:.41}[K];if(!te)return;let J=new Fe.Vector3(0,1,0);R(()=>{pe.position.copy(ae.point),pe.quaternion.setFromUnitVectors(J,ae.back),pe.scale.setScalar(Math.max(.001,te*ae.strength))})}),ye}import*as Je from"three";var g1=`
uniform float clock, chaos;
uniform vec2 drift;
const float TAU=6.28318530718;
vec2 axis(float h) {
  return drift*h*h*.11 + (vec2(sin(h*6.-clock*1.65),cos(h*7.-clock*1.45))*h*.32
            +vec2(sin(h*12.+clock),cos(h*10.+clock))*.093)*chaos;
}
float widthAt(float h) {
  #ifdef WHIRLPOOL
  return .24+2.2*h+.51*h*h+.058*chaos*sin(19.*h+clock*2.7);
  #endif
  return .295+.82*h+.51*h*h+.69*exp(-h*17.)+chaos*(.075*sin(h*16.-clock*3.)+.036*cos(h*21.+clock*2.7));
}
vec3 xyz(float a,float h,float r) {
  vec2 p=axis(h)+vec2(cos(a),sin(a))*r;
  #ifdef WHIRLPOOL
  float lip=smoothstep(.72,1.1,h);
  float y=2.28*(1.-exp(-3.3*h))-.62*lip;
  y+=chaos*h*(.18*sin(4.*a+clock*3.-8.*h)+.059*cos(11.*a+2.*clock));
  return vec3(p.x,max(.03,y),p.y);
  #else
  return vec3(p.x,h*5.18,p.y);
  #endif
}
`,x1=`
float hash(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float n2(vec2 p) {
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float fbm(vec2 p) {
  return n2(p)*.57+n2(p*2.13)*.29+n2(p*4.5)*.14;
}
`,y1=`
uniform vec3 deep,mid,hot;
uniform float style;
vec3 ramp(float x){
 x=clamp(x,0.,1.);
 if(style>1.5) x=floor(x*4.99)*.25;
 else if(style>.5) x=mix(x,floor(x*7.99)/7.,.45);
 vec3 c=mix(deep*.73,mid,smoothstep(.15,.55,x));
 return mix(c,hot*1.2,smoothstep(.49,1.,x));
}`;function Sn(s,t){let e=t.seed>>>0,a=()=>(e=Math.imul(e,1664525)+1013904223>>>0)/4294967296,o=t.id===168||t.id===607||t.id===559,l=t.id===168||t.id===607||t.id===76,f=[1,.82,.59,.39][t.lod]??1,p={};o&&(p.WHIRLPOOL=1),l&&(p.SEA_SPRAY=1),f<.6&&(p.LOW_DETAIL=1);let c=t.style==="natural"?0:t.style==="toon"?2:1,d={clock:{value:0},chaos:{value:t.turbulence},drift:{value:new Je.Vector2},style:{value:c},deep:{value:new Je.Color(t.colors[0])},mid:{value:new Je.Color(t.colors[1])},hot:{value:new Je.Color(t.colors[2])},level:{value:t.density}};function n(b,F,z,O,ie={}){let ae=new Je.ShaderMaterial({uniforms:d,defines:p,transparent:!0,side:Je.DoubleSide,depthWrite:!1,forceSinglePass:!0,vertexShader:g1+F,fragmentShader:y1+z.replace(/END/g,`
#include <colorspace_fragment>
`),...ie}),N=new Je.Mesh(b,ae);return N.frustumCulled=!1,N.renderOrder=O,s.add(N),N}for(let b=0;b<2;b++){let F=o?7.22:5.15,z=n(new Je.PlaneGeometry(F,F),`
      varying vec2 coord;
      void main(){coord=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,`varying vec2 coord;uniform float clock;
      void main(){float d=length(coord);
        float light=1.-smoothstep(.15,.96,d);
        vec3 col=mix(deep,mid,light);
        float a=light*(.67+.12*sin(clock*4.-d*11.))+.18*(1.-smoothstep(.0,.06,abs(d-.74)));
        float angle=atan(coord.y,coord.x);
        float lane=angle*5.+clock*3.1-d*18.+.37*sin(7.*angle-clock*2.);
        float arc=abs(sin(lane*.5));
        float strands=(1.-smoothstep(.0,.11+fwidth(arc),arc))*smoothstep(.1,.52,d)*(1.-smoothstep(.74,.97,d));
        col=mix(col,hot,strands*.76);
        a+=strands*.78;
        gl_FragColor=vec4(col,a*${b?"1.":"0.68"});END}`,1+b,{blending:b?Je.AdditiveBlending:Je.NormalBlending});z.rotation.x=-Math.PI*.5,z.position.y=.019}for(let b=0;b<2;b++){let F=b===0;n(new Je.PlaneGeometry(1,1,Math.ceil(f*88),Math.ceil(f*69)),`
    varying vec3 v;
    void main(){
      float a=uv.x*TAU;
      float h=uv.y;
      float w=a+clock*2.3-h*9.;
      float rip=(.095*sin(3.*w+h*4.)+.053*sin(5.*w+clock)+.045*sin(a*7.+clock*4.-h*15.))*chaos;
      float radius=widthAt(h)*(${F?".79":"1.0"}+rip);
      h+=sin(2.*a-clock*3.-13.*h)*.019*h*chaos;
      v=vec3(cos(a),sin(a),h);
      vec3 pos=xyz(a,h,radius);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
    }`,x1+`
    varying vec3 v; uniform float clock,chaos,level;
    void main(){
      float h=max(.0,v.z);
      float a=atan(v.y,v.x);
      float phase=a+clock*2.12-h*8.15+${F?"2.1":"0."};
      vec2 uv=vec2(phase*1.4323945,h*6.-clock*1.22);
      float noise=fbm(vec2(cos(phase)*2.6+h*4.1,sin(phase)*2.6-h*7.+clock*1.65));
      #ifdef LOW_DETAIL
      float eddy=noise;
      #else
      float eddy=fbm(vec2(cos(phase*2.)*4.-h*8.,sin(phase*2.)*3.+clock*2.1));
      #endif
      float distort=(noise-.5)*chaos;
      float turn=phase*3.+distort*4.4+.68*sin(h*15.-clock*1.9);
      float twist=.5+.5*cos(turn);
      float wave=sin(turn*2.+eddy*4.);
      float trail=.63*twist+.27*noise+.15*eddy+.10*wave;
      float density=${F?"0.83":"0.29"}+.19*level+trail*.62-h*.34;
      float edge=.65+noise*.44+.105*sin(a*5.+clock*3.-h*11.)+.056*wave-${F?".037":".0"};
      float top=edge-h;
      #ifdef WHIRLPOOL
      density+=.42;
      top+=.07;
      #endif
      float opacity=min(top*3.4,density-.55);
      float blur=style<.5?.24:(style>1.5?.006:.041);
      float alpha=smoothstep(-blur,blur,opacity);
      if(alpha<.006) discard;
      float value=${F?".29":"-.14"}+trail*.84+distort*.31+.17*(1.-h)-.36*h;
      value+=.26*exp(-h*13.)+.24*(1.-smoothstep(.0,.096,opacity));
      if(style<.5) value+=.33*(eddy-.5);
      float ridges=abs(sin(turn+eddy*2.));
      float sheen=1.-smoothstep(.0,.074+fwidth(ridges),ridges);
      vec3 color=ramp(value+sheen*.11);
      #ifdef SEA_SPRAY
      float bubbles=length(fract(vec2(phase*6.3661977+h*4.,h*13.-clock*1.7)+noise*.38)-.5);
      float froth=1.-smoothstep(.014,.104+fwidth(bubbles),abs(bubbles-.31));
      float lip=1.-smoothstep(.0,.136,top);
      color=mix(color,hot,clamp(froth*(.11+.78*lip)+.24*sheen+.58*lip,0.,1.));
      #endif
      gl_FragColor=vec4(color,alpha*${F?".995":".95"}); END
    }`,F?4:5,{side:o?Je.DoubleSide:Je.BackSide})}let h=[],w=[],G=[],M=[],v=Math.floor(10+27*t.density),T=Math.max(16,Math.ceil(48*f));for(let b=0;b<v;b++){let F=h.length/3,z=b<6,O=b%4===0,ie=a()*Math.PI*2,ae=z?.012+a()*.082:a(),N=(.025+a()**2*.24)*(O?.56:1),W=a(),U=1.3+a()*3.2,E=z?.1:.095+a()*.18,oe=1.7+a()*1.7,X=a();for(let R=0;R<=T;R++){for(let D=-1;D<=1;D+=2)h.push(R/T,D,z?2:O?1:0),w.push(ie,ae,N,W),G.push(U,E,oe,X);let Z=F+R*2;R<T&&M.push(Z,Z+1,Z+2,Z+2,Z+1,Z+3)}}let m=new Je.BufferGeometry;m.setAttribute("position",new Je.Float32BufferAttribute(h,3)),m.setAttribute("a1",new Je.Float32BufferAttribute(w,4)),m.setAttribute("a2",new Je.Float32BufferAttribute(G,4)),m.setIndex(M),n(m,`
    attribute vec4 a1,a2;
    varying vec4 v;
    void main(){
      float s=position.x;
      bool ring=position.z>1.5;
      float age=ring?a1.y:fract(a1.y+clock*(.205+a1.w*.1));
      float fade=ring?1.:smoothstep(0.,.1,age)*(1.-smoothstep(.82,1.,age));
      float h=ring?age+.027*s:age*.80+s*a2.y;
      float a=a1.x-clock*a2.z+s*a2.x;
      float wide=a1.z*pow(max(0.,sin(3.141593*s)),.82)*fade;
      h+=.016*sin(a*3.+clock*4.)*chaos+(ring?.025:.16)*wide*position.y;
      float radius=ring?(.55+a1.w*1.48-.3*s):(widthAt(h)+.07+a1.w*a1.w*.43);
      #ifdef WHIRLPOOL
      if(position.z==1.) radius+=.17+.12*sin(a+clock*4.);
      #else
      if(position.z==1.) radius+=.57+.27*sin(a+clock*4.);
      #endif
      radius+=position.y*wide*(ring?.9:.47);
      vec3 p=xyz(a,h,radius);
      v=vec4(s,position.y,fade,a2.w);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,`
    varying vec4 v;
    void main(){
      float x=-.15+.91*v.w+.22*v.y+.26*v.x;
      float f=v.x, y=v.y+.15*sin(f*15.+v.w*37.)+.047*cos(f*29.);
      float ribbon=abs(y)-.71;
      float lace=abs(y-.78+.12*sin(11.*f))-.042;
      float stroke=min(ribbon,lace);
      float aa=max(.041,.61*fwidth(stroke));
      float alpha=smoothstep(.0,.56,v.z)*(1.-smoothstep(-aa,aa,stroke));
      float rim=1.-smoothstep(.01,.092+aa,abs(ribbon+.152));
      float cut=1.-smoothstep(.01,.109+aa,abs(y+.33));
      vec3 color=mix(ramp(x-.18*cut),hot,rim*.68);
      gl_FragColor=vec4(color,alpha); END
    }`,7);let A=Math.max(40,Math.floor(230*t.density)),S=new Je.InstancedBufferGeometry().copy(new Je.OctahedronGeometry(1,0)),k=new Float32Array(A*4);for(let b=0;b<k.length;b++)k[b]=a();if(S.setAttribute("props",new Je.InstancedBufferAttribute(k,4)),S.instanceCount=A,n(S,`
    attribute vec4 props;
    varying float shade;
    void main(){
      float h=fract(props.x+clock*(.13+.28*props.y));
      float a=TAU*props.z-clock*(1.9+2.6*props.x)+6.*h;
      float rr=widthAt(h)+props.w*1.42+.04;
      float k=.015+.046*pow(props.y,3.);
      bool dark=props.z<.18;
      if(dark) k*=1.6;
      k*=smoothstep(.0,.09,h)*(1.-smoothstep(.83,1.,h));
      vec3 p=xyz(a,h,rr);
      vec3 vert=position*k;
      p+=vec3(cos(a)*vert.x+sin(a)*vert.z*1.6,vert.y+vert.z*.42,sin(a)*vert.x-cos(a)*vert.z*1.6);
      shade=dark?(-.1-.2*normal.y):(.32+.68*props.y+.2*sin(clock*4.+a));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,`varying float shade;
      void main(){gl_FragColor=vec4(shade<0.?deep*.1+vec3(-shade*.13):ramp(shade),1.);END}`,9),l||f>.58){let b=Math.max(24,Math.round((l?318:146)*t.density)),F=new Je.InstancedBufferGeometry().copy(new Je.PlaneGeometry(2,2));F.setAttribute("jet",new Je.InstancedBufferAttribute(Float32Array.from({length:b*4},a),4)),F.instanceCount=b,n(F,`
      attribute vec4 jet;
      varying vec2 q;
      varying float opacity;
      void main(){
        float t=fract(jet.x+clock*(.45+.37*jet.y));
        float a=jet.z*TAU-clock*1.91+t*2.51;
        float h=jet.w*.82+.07;
        #ifdef WHIRLPOOL
        h=.44+jet.w*.46;
        #endif
        float span=widthAt(h)+.46*t;
        vec3 p=xyz(a,h,span);
        vec3 origin=p;
        vec3 next=xyz(a+.025,h,span+.0046);
        float launch=.45+1.23*jet.y;
        p.y+=launch*(4.*t*(1.-t)-.43*t);
        vec3 tangent=next-origin;
        tangent.y+=launch*(3.57-8.*t)*.01;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        vec2 dir=normalize((modelViewMatrix*vec4(tangent,0.)).xy+vec2(.0001));
        float radius=(.012+.041*jet.x*jet.x)*length(modelViewMatrix[0].xyz);
        vec2 side=vec2(-dir.y,dir.x);
        mv.xy+=radius*(position.x*side+position.y*dir*(1.12+2.2*abs(.5-t)));
        q=position.xy;
        opacity=smoothstep(.0,.16,t)*(1.-smoothstep(.58,1.,t));
        gl_Position=projectionMatrix*mv;
      }`,`
      varying vec2 q;
      varying float opacity;
      void main(){
      #ifdef SEA_SPRAY
        float d=length(q-vec2(0.,clamp(q.y,-.32,.19)))-.54-.21*q.y;
        float light=1.-smoothstep(.03,.24,length(q-vec2(-.21,.38)));
        vec3 color=mix(mid,hot,.54+.39*q.y)+hot*light*1.74;
      #else
        float d=abs(q.x)+.31*abs(q.y)-.28;
        vec3 color=mix(mid,hot,.71)*1.44;
      #endif
        float gg=max(.02,.53*fwidth(d));
        gl_FragColor=vec4(color,opacity*(1.-smoothstep(-gg,gg,d)));END
      }`,10)}let u=new Je.InstancedBufferGeometry().copy(new Je.PlaneGeometry(1,1));u.setAttribute("rank",new Je.InstancedBufferAttribute(new Float32Array([0,.14,.29,.45,.6,.77,.88]),1)),u.instanceCount=7,n(u,`
    attribute float rank; varying vec2 coord; varying float h;
    void main(){
      h=rank;
      vec4 mv=modelViewMatrix*vec4(xyz(.0,h,.0),1.);
      mv.xy+=vec2(position.x*1.35,position.y)*(.9+min(1.63,widthAt(h))*3.35)*length(modelViewMatrix[0].xyz);
      gl_Position=projectionMatrix*mv;
      coord=uv-.5;
    }`,`
    varying vec2 coord; varying float h;
    void main(){float f=max(0.,1.-length(coord)*2.);gl_FragColor=vec4(mix(mid,deep,.39),(.26-.14*h)*f*f);END}
    `,8,{blending:Je.AdditiveBlending});let x=a()*19;return(b,F,z)=>{d.clock.value=b+x,d.drift.value.set(F,z)}}import*as at from"three";var Fs;function b1(){if(!Fs){let a=4718593,o=new Float32Array(884736),l=new Float32Array(884736);for(let p=4,c=1.16;p<=64;p*=2,c*=.57){let d=new Float32Array(p**3);for(let w=0;w<d.length;w++)a=Math.imul(a,1664525)+1013904223>>>0,d[w]=a/4294967296-.5;let n=Array.from({length:96},(w,G)=>{let M=G*p/96,v=Math.floor(M),T=M-v;return[v,(v+1)%p,T*T*(3-2*T)]}),h=0;for(let[w,G,M]of n)for(let[v,T,m]of n){let A=(w*p+v)*p,S=(w*p+T)*p,k=(G*p+v)*p,u=(G*p+T)*p;for(let x=0;x<96;x++){let[b,F,z]=n[x],O=d[A+b]*(1-z)+d[A+F]*z,ie=d[S+b]*(1-z)+d[S+F]*z,ae=d[k+b]*(1-z)+d[k+F]*z,N=d[u+b]*(1-z)+d[u+F]*z,W=((1-m)*O+m*ie)*(1-M)+((1-m)*ae+m*N)*M;o[h]+=W*c,l[h++]+=Math.abs(W)*c}}}let f=Fs=new Uint8Array(884736*2);for(let p=0;p<884736;p++)f[p*2]=Math.max(0,Math.min(255,128+o[p]*220)),f[p*2+1]=Math.min(255,l[p]*380)}let e=new at.Data3DTexture(Fs,96,96,96);return e.format=at.RGFormat,e.minFilter=e.magFilter=at.LinearFilter,e.wrapS=e.wrapT=e.wrapR=at.RepeatWrapping,e.unpackAlignment=1,e.needsUpdate=!0,e}var Pn=`
uniform float clock, chaos, weight, funnel, burn, phase;
uniform vec2 breeze;
uniform vec3 shadowHue, brightHue, coreHue;
const float TAU=6.28318530718;
vec2 axis(float h){
  return .108*breeze*h*h+chaos*h*vec2(.237*sin(h*7.1-clock*1.86)+.085*cos(h*12.6+clock*2.7),.26*cos(h*8.6-clock*1.65));
}
float radius(float h){
  return .335+.69*h+.49*h*h+.67*exp(-h*17.)+.029*chaos*sin(clock*3.4-h*15.);
}
mat2 swing(float x){float c=cos(x),s=sin(x);return mat2(c,s,-s,c);}
`;function Fn(s,t){let e=[76,607,168].includes(t.id),a=[168,559,607].includes(t.id),o=t.id===412||t.id===446,l=!o&&![68,75,76,121,168,529,559,607,809,842,874].includes(t.id),f=t.lod??0,p=f>=2||t.quality==="eco",c=f===0&&!p,d=[68,559,842].includes(t.id),n=[574,881].includes(t.id),h=t.seed>>>0,w=()=>(h=Math.imul(h,1664525)+1013904223>>>0)/4294967296,G=k=>({value:k}),M={clock:G(0),phase:G(w()*53),chaos:G(t.turbulence??1),breeze:G(new at.Vector2),weight:G(t.density??1),shadowHue:G(new at.Color(t.colors[0])),brightHue:G(new at.Color(t.colors[1])),coreHue:G(new at.Color(t.colors[2])),flowTex:G(b1()),burn:G(o?1:l?.63:e?.06:0),funnel:G(a?1.54:5.94),quality:G(t.lod===3?19:t.lod===2?27:t.lod===1?40:t.quality==="eco"?36:t.quality==="ultra"?82:58)};function v(k,u,x,b,F={}){let z=new at.ShaderMaterial({uniforms:M,transparent:!0,depthWrite:!1,forceSinglePass:!0,vertexShader:Pn+u,fragmentShader:Pn+x.replace(/END_COLOR/g,`
#include <colorspace_fragment>
`),...F}),O=new at.Mesh(k,z);return O.frustumCulled=!1,O.renderOrder=b,s.add(O),O}v(new at.BoxGeometry(2,2,2),`
    varying vec3 eye,back,halfBox;
    void main(){
      halfBox=vec3(3.2+.11*abs(breeze.x),funnel*.5,3.2+.11*abs(breeze.y));
      eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
      back=position*halfBox+vec3(0.,halfBox.y,0.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(back,1.);
    }`,`
    precision highp sampler3D;
    varying vec3 eye,back,halfBox;
    uniform sampler3D flowTex;
    uniform float quality;
    float randPixel(vec2 p){vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
    // Signed distances are expressed in local funnel radii. A polynomial
    // union avoids hard seams where independent circulation cells meet.
    float softUnion(float a,float b,float k){
      float h=max(k-abs(a-b),0.)/k;
      return min(a,b)-.25*k*h*h;
    }
    void main(){
      vec3 rd=normalize(back-eye);
      vec3 origin=eye-vec3(0.,halfBox.y,0.);
      vec3 inv=sign(rd+1.e-7)/max(abs(rd),vec3(.000001));
      vec3 a=(-halfBox-origin)*inv,b=(halfBox-origin)*inv;
      vec3 front=min(a,b),rear=max(a,b);
      float nearT=max(0.,max(front.x,max(front.y,front.z)));
      float endT=min(rear.x,min(rear.y,rear.z));
      if(endT<=nearT)discard;
      // Bound the visible range before marching. This keeps fine structure
      // close to the ground even when the wind bends the top far off axis.
      float den=dot(rd.xz,rd.xz);
      if(den>.035){
        float at=-dot(eye.xz,rd.xz)/den;
        float centerHeight=clamp((eye.y+rd.y*at)/funnel,0.,1.);
        float approx=min(1.,centerHeight+.47*abs(rd.y)+.07);
        float extent=radius(approx)*1.84+.4+.115*length(breeze)*approx*approx;
        if(funnel<2.)extent=3.1;
        nearT=max(nearT,at-extent/sqrt(den));
        endT=min(endT,at+extent/sqrt(den));
      }
      if(endT<=nearT)discard;
      float dt=(endT-nearT)/quality;
      float dist=nearT+dt*randPixel(gl_FragCoord.xy);
      vec3 light=vec3(0.);
      float through=1.;
      float t=clock;
      float fire=smoothstep(.15,.83,burn);
      vec3 warm=mix(shadowHue,brightHue,.26);
      vec3 soot=mix(shadowHue*.16+vec3(.032,.036,.042),vec3(.016,.012,.011),fire);
      float scatterExt=3.1*pow(max(weight,.1),.68);
      float pulse=.5+.5*sin(clock*2.7+phase);
      vec3 keyLight=normalize(vec3(-.69,.67,.26));
      float backlit=pow(max(0.,dot(-rd,keyLight)),4.);
      for(int i=0;i<82;i++){
        if(dist>endT||through<.012)break;
        vec3 p=eye+rd*dist;dist+=dt;
        float h=clamp(p.y/funnel,0.,1.);
        vec2 lateral=p.xz-axis(h);
        float len=length(lateral);
        float span=radius(h);
        if(funnel<2.)span=2.33*pow(.08+h,.58);
        if(len>span*2.05+.19)continue;
        float radial=len/span;
        float angle=h*${t.id===446?"13.5":e?"8.2":d?"9.5":"10.6"}-t*2.35+.31*sin(h*9.13-t*2.18);
        vec2 twisted=swing(angle)*lateral;
        // The large eddy drags the fine field with it. Differential rotation
        // folds the illuminated shell back into the cooler outer smoke.
        vec3 loc=vec3(twisted.x,p.y*.68-t*.81,twisted.y);
        vec2 large=texture(flowTex,loc*.32+phase).rg-.5;
        float warp=large.x*(.52+.71*chaos);
        vec2 shear=swing(.43*radial+warp*.9+angle*.22)*twisted;
        vec3 q=vec3(shear.x,p.y*.63-.78*t,shear.y)+vec3(large.x,large.y,-large.x)*.31*chaos;
        vec2 fine=texture(flowTex,q*vec3(1.48,.61,1.64)+phase).rg-.5;
        vec2 fizz=${p?"fine*.44":"texture(flowTex,q*3.79+fine.y*.11-vec3(0.,.61*t,0.)).rg-.5"};
        float turb=warp+(.54*fine.x+.21*fizz.x)*(.32+.68*chaos);
        float curl=sin(atan(twisted.y,twisted.x+.00001)*3.+turb*2.3+1.25*radial+h*2.1);
        vec2 cell=twisted/span+vec2(fine.y,fine.x)*.21*chaos;
        // Flame envelope, two separated helical tubes and the low toroidal
        // roll all share a single extinction/emission integration pass.
        float body=radial-.83-.34*curl-turb*.93;
        float lead=length(cell-vec2(1.05+warp*.34,.28*curl))-${t.id===446?".39":".229"}-.12*fine.y;
        ${p?"float satellite=lead;":`
        float lee=length(cell+vec2(.73+.32*curl,1.01+warp*.61))-.125-.13*fine.x;
        float satellite=softUnion(lead,lee,.16);`}
        float rolling=length(vec2(len-.91-warp*.24,p.y-.16-.17*curl))-.16;
        float field=softUnion(body,satellite,.31);
        field=softUnion(field,rolling*1.69,.17);
        float sheet=exp(-abs(field+.026+.18*fizz.x)*8.6);
        float core=-field;
        float hot=core+.14*large.y+.15*fine.y+.1*fizz.y+.16*sheet;
        float fray=h+.17*turb-.05*curl;
        float cap=1.-smoothstep(.76,1.,fray);
        float metal=1.-smoothstep(.26,.9,h);

        float collar=exp(-h*22.);
        float ashes=smoothstep(.31,.83,fray)*smoothstep(-.72,.18,core)*(.89+.91*large.y);
        float fireFront=smoothstep(-.34,.4,hot)*smoothstep(-.48,.57,core+.14);
        float edgeFall=1.-smoothstep(.9,1.,h);
        float matter=(fireFront*(1.-.33*h)+ashes*.55+sheet*.12)*cap*edgeFall;
        if(matter<.002)continue;

        float oxygen=clamp(.40+.42*hot+.21*large.y+.24*fine.x+.16*fizz.x+.03*collar-.115*h,0.,1.);
        float tongue=clamp(.53+.5*hot+.19*curl+.15*fine.y+.027*collar-h*.37,0.,1.);
        float fuel=mix(oxygen,tongue,.62);
        float bod=clamp(fuel*1.04+.095*metal-.03*collar-.055,0.,1.);
        float charred=smoothstep(.06,.41,bod);
        vec3 col=mix(soot,shadowHue*.48,charred);
        col+=warm*pow(bod,2.)*1.08+brightHue*pow(bod,3.7)*2.34+coreHue*pow(bod,8.1)*2.95;
        col*=.18+.82*(1.-smoothstep(.53,1.0,fray));
        col=mix(col,soot*(1.+large.y),smoothstep(.47,.99,fray)*smoothstep(.10,.68,.67-bod));
        // A short up-light probe approximates self-shadow. Reuse the
        // coarser density when the emitter is too distant for penumbrae.
        vec3 normal=normalize(vec3(lateral.x,.26+.36*fine.y,lateral.y));
        float incident=.48+.49*dot(normal,keyLight);
        ${c?`
        float cover=texture(flowTex,loc*.32+phase+vec3(-.073,.081,.047)).r;
        float occlusion=1.-.61*smoothstep(.35,.91,cover+.23*core);
        `:"float occlusion=.82-.21*large.x;"}
        float lightWrap=.19+incident*occlusion+.17*backlit;
        float rib=sheet*(.52+.46*fine.y+.29*fizz.x);
        vec3 scatter=mix(soot,brightHue*.79+coreHue*.17,clamp(.42+fine.x*.41+.83*turb+.24*curl+.22*radial,0.,1.));
        scatter=scatter*lightWrap+coreHue*rib*(.15+.47*incident);
        ${e?"scatter+=coreHue*pow(max(0.,fizz.y+.38),3.)*sheet*.88;":""}
        ${t.id===529?"scatter+=coreHue*exp(-abs(fine.x+.05)*72.)*sheet*(1.+5.*pow(pulse,11.));":""}
        // Below the flame cap, thin hot reaction fronts wrap around pockets
        // of soot. Warm light leaks into the overhanging cooler vortices.
        col*=.67+.27*occlusion;
        col+=brightHue*sheet*(.14+.59*metal)*(.71+pulse*.29);
        col+=coreHue*pow(bod,5.)*rib*.77;
        col+=warm*ashes*incident*occlusion*.27;
        col=mix(scatter,col,fire);
        float trans=exp(-dt*scatterExt*matter);
        light+=through*(1.-trans)*col;
        through*=trans;
      }
      float alpha=1.-through;
      if(alpha<.005)discard;
      gl_FragColor=vec4(max(light/alpha,vec3(0.)),alpha);
      END_COLOR
    }`,4,{side:at.BackSide,depthTest:!1});let T=v(new at.PlaneGeometry(5.62,5.62),`
    varying vec2 uv0;
    void main(){uv0=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `,`
    precision highp sampler3D;
    uniform sampler3D flowTex; varying vec2 uv0;
    void main(){
      float r=length(uv0);
      vec2 uv=swing(clock*.29+r*1.3)*uv0;
      vec2 f=texture(flowTex,vec3(uv*1.63,clock*.13)).rg;
      float grains=texture(flowTex,vec3(uv0*7.4,phase)).r;
      float ring=exp(-6.*abs(r-.55+.24*(f.x-.5)));
      float factor=clamp((.88+f.x*.42-r)*.77,0.,1.);
      float coals=smoothstep(.54,.91,grains*.5+f.y*.51)*ring;
      float a0=atan(uv.y,uv.x+.0001);
      float grooves=abs(sin(a0*6.+8.9*r+2.7*f.x+.47*grains));
      float wake=exp(-grooves*9.2)*ring*(.51+.45*f.y);
      coals+=wake*.47;
      vec3 col=shadowHue*factor*.29+brightHue*(factor*factor+coals*2.)+coreHue*coals*coals*1.46;
      float a=clamp(.56*factor+.55*ring+coals+.31*wake,0.,1.)*(1.-smoothstep(.71,1.,r));
      gl_FragColor=vec4(col,a*(.35+.64*burn));
      END_COLOR
    }`,2,{side:at.DoubleSide,blending:at.AdditiveBlending});T.rotation.x=-Math.PI*.5,T.position.y=.024;let m=Math.max(16,Math.floor((o?1360:650)*(t.density??1)*(p?.45:1))),A=new at.InstancedBufferGeometry().copy(new at.PlaneGeometry(2,2)),S=new Float32Array(m*4);for(let k=0;k<S.length;k++)S[k]=w();if(A.setAttribute("seed4",new at.InstancedBufferAttribute(S,4)),A.instanceCount=m,v(A,`
    attribute vec4 seed4;
    varying vec2 vUV;
    varying vec4 mote;
    vec3 stream(float age,vec4 s,float kind){
      float a=s.x*TAU+age*(9.6+s.w*4.)-clock*.97;
      float b=.22+.78*s.w+.48*sin(6.7*age+s.y*TAU)*chaos;
      float h=age*(.32+.74*s.z);
      float r=radius(h)*(.93+s.z*.63)+b*.92+age*s.w*.39;
      if(kind>.5){
        // Rolling fragments thrown from the base curve back under gravity.
        h=max(0.,h-.57*age*age);
        r=.51+age*(1.74+1.24*s.x)+b*.39;
        a-=age*6.4;
      }
      if(funnel<2.)r=2.*sqrt(max(age,0.))*s.z+.12;
      vec2 xz=axis(h)+r*vec2(cos(a),sin(a))+.15*breeze*age*age;
      return vec3(xz.x,h*funnel+.12*sin(2.*a)*age,xz.y);
    }
    void main(){
      float speed=.20+seed4.x*.38;
      float age=fract(seed4.y+clock*speed);
      float ash=step(${n?".57":d?".73":".91"},seed4.w);
      vec3 p=stream(age,seed4,ash);
      vec3 prev=stream(age-.004*speed,seed4,ash);
      vec4 mv=modelViewMatrix*vec4(p,1.);
      vec2 path=(modelViewMatrix*vec4(p-prev,0.)).xy;
      vec2 normal=normalize(path+vec2(.0001));
      float flake=cos(clock*5.2+seed4.x*27.);
      if(ash>.5)normal=swing(clock*3.7+seed4.y*9.)*normal;
      float w=(.0058+.008*seed4.x*seed4.x)*(1.+ash*${n?"4.":"1.42"})*length(modelViewMatrix[0].xyz);
      float trail=length(path)*(.62+seed4.y*1.56)*(1.-ash);
      mv.xy+=vec2(normal.y,-normal.x)*position.x*w*(1.-ash*.49*abs(flake))+normal*position.y*(w+trail);
      gl_Position=projectionMatrix*mv;
      vUV=position.xy;
      float energy=seed4.z*.53+.47*(1.-age);
      float behind=smoothstep(-1.3,1.1,(modelViewMatrix*vec4(p.x,0.,p.z,0.)).z);
      float fade=smoothstep(.0,.061,age)*(1.-smoothstep(.58,.99,age))*(.71+.28*sin(clock*10.+seed4.x*161.));
      mote=vec4(energy,fade*(.41+.59*behind)*smoothstep(.0,.12,p.y),ash,flake);
    }`,`
    varying vec2 vUV;
    varying vec4 mote;
    void main(){
      vec2 p=vUV;
      float tip=length(vec2(p.x,p.y-.32));
      float d=length(vec2(p.x*(1.-p.y*.35),p.y));
      float alpha=(1.-smoothstep(.08,1.,d))*(.62+.51*exp(-tip*4.));
      vec3 color=mix(shadowHue,brightHue,mote.x)*2.65+coreHue*pow(mote.x,3.)*1.8;
      if(mote.z>.5){
        float edge=abs(p.x+.21*p.y)+abs(p.y-.13*p.x)*.71;
        alpha=1.-smoothstep(.48,.92,edge);
        color=${n?"mix(shadowHue,coreHue,.58+.36*mote.w)":d?"mix(shadowHue*.14,brightHue*.51,mote.x)":e?"coreHue*.82":"shadowHue*.061+brightHue*.35*smoothstep(.35,.91,edge)"};
      }
      gl_FragColor=vec4(color,alpha*mote.y*1.17);
      END_COLOR
    }`,13,{side:at.DoubleSide}),!p){let k=Math.max(4,Math.min(46,Math.round((c?27:16)*(t.density??1)))),u=new at.InstancedBufferGeometry().copy(new at.PlaneGeometry(1,1,c?42:25,1)),x=new Float32Array(k*4);for(let b=0;b<x.length;b++)x[b]=w();u.setAttribute("eddy",new at.InstancedBufferAttribute(x,4)),u.instanceCount=k,v(u,`
      attribute vec4 eddy;
      varying vec4 st; varying vec2 trailState;
      vec3 drift(float u,float life){
        float h=life*(.64+.47*eddy.y)+(u-.5)*(.11+.26*eddy.z);
        float a=eddy.x*TAU+h*${t.id===446?"-13.5":e?"-8.2":d?"-9.5":"-10.6"}+clock*2.35;
        float hook=sin(5.*u+eddy.z*TAU+clock*.87);
        a+=.29*hook-.36*u*u-.17*chaos*sin(3.*u+clock+eddy.w*TAU);
        float r=radius(max(h,0.))*(1.12+.32*eddy.w)+.13+.56*eddy.y+.14*hook;
        if(funnel<2.)r=2.15*sqrt(max(0.,h))+.47*eddy.w;
        vec2 lateral=axis(h)+r*vec2(cos(a),sin(a));
        return vec3(lateral.x,h*funnel+.12*hook,lateral.y);
      }
      void main(){
        float u=uv.x;
        float life=fract(eddy.w+clock*(.13+.13*eddy.x));
        vec3 p=drift(u,life),delta=drift(u+.003,life)-p;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        vec2 tangent=(modelViewMatrix*vec4(delta,0.)).xy;
        vec2 side=normalize(vec2(-tangent.y,tangent.x)+vec2(.0001));
        float nearSide=(modelViewMatrix*vec4(p.x,0.,p.z,0.)).z;
        float width=.036+.146*eddy.z;
        mv.xy+=side*position.y*2.*width*sin(u*3.141592)*length(modelViewMatrix[0].xyz);
        gl_Position=projectionMatrix*mv;
        float front=smoothstep(-1.3,.18,nearSide);
        float vis=smoothstep(.02,.21,life)*(1.-smoothstep(.68,.98,life));
        vis*=smoothstep(.04,.31,p.y)*(1.-smoothstep(.78*funnel,funnel,p.y));
        st=vec4(u,position.y*2.,vis*(.11+.89*front),eddy.x);
        trailState=vec2(eddy.y,eddy.z);
      }`,`
      precision highp sampler3D;
      uniform sampler3D flowTex;
      varying vec4 st; varying vec2 trailState;
      void main(){
        if(st.z<.006)discard;
        float u=st.x;
        vec2 f=texture(flowTex,vec3(u*.79-clock*.28,st.y*.094+st.w,trailState.x+clock*.16)).rg;
        float d=abs(st.y+.51*(f.x-.5)+.063*sin(u*33.+clock*3.));
        float haze=pow(max(0.,1.-d),2.);
        float vein=exp(-19.*d);
        float split=exp(-abs(d-.41+.29*f.x)*31.)*f.y;
        float taper=sin(u*3.141592);
        float a=(.45*haze+.76*vein+.59*split)*taper*st.z*(.31+.93*f.x);
        vec3 color=mix(shadowHue,brightHue,.44+.5*f.y)+coreHue*(.47+vein+.33*split);
        gl_FragColor=vec4(color*(.8+.41*burn),a*${t.style==="natural"?".45":"1."});
        END_COLOR
      }`,9,{side:at.DoubleSide,blending:at.AdditiveBlending})}return(k,u=0,x=0)=>{M.clock.value=(a?-1:1)*k*(o?.91:.73)+M.phase.value,M.breeze.value.set(u,x)}}import*as xt from"three";function Ya(s,t){let{kind:e,id:a,seed:o,colors:l,density:f=1,turbulence:p=1,mod:c=!1,quality:d="auto"}=t,n=f*(d==="eco"?.72:d==="ultra"?1.22:1),h=Math.min(3,Math.max(0,t.lod|0)),w=(d==="eco"?.78:d==="ultra"?1.21:1)*[1,.86,.75,.56][h],G=d!=="eco"&&h<2,M={day:[1.06,1.05,1],night:[.27,.48,.83],dusk:[1.14,.79,.69],studio:[.85,.94,1]}[t.mood]||[1,1,1],v=(Math.imul(a+17,2654435761)^(o|0))>>>0,T=()=>(v=Math.imul(v,1664525)+1013904223>>>0)/4294967296,m=(...D)=>D.includes(a),A=new xt.DataTexture(Uint8Array.from({length:65536},()=>T()*255),256,256,xt.RedFormat);A.wrapS=A.wrapT=xt.RepeatWrapping,A.minFilter=A.magFilter=xt.LinearFilter,A.needsUpdate=!0;let S=m(70,157,181,182,183,384,413,414,415,428,430,431,448,883,956,963),k=m(5,6,19,44,45,51,52,53,54,55,56,57,58,59,60,61,62,129,151,152,154,155,156,159,160,161,162,163,164,165,167,169,171,172,173,174,175,176,177,178,179,190,195,198,199,200,340,459,465,475,476,486,492,500,518,541,603,604,606,609,872,929,957),u=D=>({value:D}),x={phaseClock:u(0),azimuth:u((o??a)*.71%(Math.PI*2)),sunColor:u(new xt.Vector3(...M)),seconds:u(0),breeze:u(new xt.Vector2),atlas:u(A),detail:u(p),deep:u(new xt.Color(l[0])),tint:u(new xt.Color(l[1])),light:u(new xt.Color(l[2])),hot:u(S?1:0),clearWater:u(k?1:0),code:u(a),extra:u(c?1:0),coverage:u(n)},b=`
    uniform float phaseClock,azimuth,seconds,detail,code,extra,hot,clearWater,coverage;
    uniform sampler2D atlas;
    uniform vec3 deep,tint,light,sunColor;
    varying float elongation;
    uniform vec2 breeze;
    varying vec3 vWorld;
    varying vec2 uv0,flow;
    varying vec4 pInfo;
    const float tau=6.28318530718;
    float sat(float x){return clamp(x,0.,1.);}
    float bell(float x){return max(0.,x*(1.-x)*4.);}
    vec2 polar(float a){return vec2(cos(a),sin(a));}
    float N(vec2 p) {
      vec2 f=fract(p);
      return texture2D(atlas,(floor(p)+f*f*(3.-2.*f)+.5)*(1./256.)).r;
    }
    float V(vec2 m){
      const mat2 r=mat2(1.59,1.39,-1.39,1.59);
      float v=.55*N(m);m=r*m+18.47;
      v+=.26*N(m);m=r*m+11.25;
      ${G?"v+=.13*N(m)+.06*N(r*m);return v;":"return v*1.234568;"}
    }
    float FB(vec2 m){
      ${G?"return .56*N(m)+.29*N(m*2.08+32.)+.15*N(m*4.29+78.);":"return .67*N(m)+.33*N(m*2.08+32.);"}
    }
    float life(float t){return smoothstep(0.,.04,t)*(1.-smoothstep(.72,1.,t));}
    float fadeOut(float t){return 1.-smoothstep(.75,1.,t);}
    vec3 pearl(){
      vec3 neutral=mix(vec3(.82,.93,1.),light,.29);
      return mix(mix(tint,light,.61),neutral,clearWater*.92);
    }
  `,F=`
    // Jittered bubble rims in flowing cells with derivative filtering.
    float suds(vec2 coord,float amount){
      ${G?`
        float seed=N(floor(coord)+17.);
        vec2 local=fract(coord)-.5+.19*vec2(seed-.5,fract(9.73*seed)-.5);
        float d=length(local)-mix(.11,.39,seed);
        float aa=clamp(.65*fwidth(d),.016,.26);
        float film=1.-smoothstep(.021,.042+aa,abs(d));
        float skin=smoothstep(-aa,aa,d);
        return amount*mix(1.,.34+.5*skin+.59*film,1.-smoothstep(.14,.46,aa));`:"return amount;"}
    }
    vec3 material(vec3 norm,float thickness,float bubbles,float grain) {
      vec3 cam=normalize(cameraPosition-vWorld);
      vec3 n=dot(norm,cam)<0.?-norm:norm;
      float cosine=sat(dot(n,cam));
      float fresnel=.02037+.97963*pow(1.-cosine,5.);
      vec3 reflection=reflect(-cam,n);
      vec3 transmitted=refract(-cam,n,.7502);
      vec3 key=normalize(vec3(-.44,.68,.59));
      float lit=.32+.49*sat(dot(n,key))+.24*sat(n.y);
      float keyDot=sat(dot(reflection,key));
      float rimKey=sat(dot(reflection,normalize(vec3(.54,.42,-.75))));
      float glare=pow(keyDot,142.)+pow(rimKey,210.)*.74;
      // Sky, mountain silhouette, low sun and reflected ground.
      float ridge=.081+.066*sin(reflection.x*16.+reflection.z*6.)+.042*(grain-.5);
      float horizon=smoothstep(ridge-.052,ridge+.063,reflection.y);
      vec3 sky=mix(vec3(.019,.046,.069),mix(vec3(.63,.82,1.),vec3(.075,.24,.49),sat(reflection.y)),horizon);
      sky+=vec3(.95,.74,.57)*pow(keyDot,14.)+vec3(.65,.83,1.)*pow(rimKey,22.);
      // Project a refracted ray through the local layer and integrate
      // wavelength-dependent attenuation. Short paths retain the caustic.
      float path=(.23+sat(thickness)*1.3)/max(.4,-dot(transmitted,n));
      vec3 ray=vWorld+transmitted*path;
      vec2 floorUV=ray.xz+ray.y*vec2(.34,.85)-breeze*seconds*.022;
      float rays=sin(floorUV.x*9.1+floorUV.y*5.2+seconds*1.41)+cos(floorUV.y*11.7-seconds*1.72+grain*3.1);
      float focus=exp(-7.3*abs(rays));
      vec3 pigment=mix(tint,vec3(.003,.32,.35)+tint*.14,clearWater*.7);
      vec3 transmittance=exp(-(vec3(2.18,1.48,1.26)-pigment*.88)*path);
      vec3 bed=(vec3(.15,.24,.27)+.56*pigment)*(.52+.51*grain+.79*focus);
      vec3 through=mix(deep*.24+pigment*.17,bed,transmittance);
      through+=pigment*(.05+.26*pow(sat(dot(-transmitted,key)*.5+.53),4.))*(.32+.68*grain);
      vec3 col=mix(through*(.29+1.24*lit),sky,.07+.9*fresnel);
      vec3 white=pearl()*(.56+.61*lit)*(.63+.52*grain);
      col=mix(col,white,sat(bubbles));
      col+=vec3(3.2,2.95,2.73)*glare*(1.-sat(bubbles));
      col*=mix(vec3(1.),sunColor,.83);
      vec3 lava=mix(deep*.24,tint*1.63,smoothstep(.22,.62,grain))*1.33;
      lava+=light*2.4*pow(sat(grain+bubbles*.58),5.);
      return mix(col,lava,hot);
    }
    vec3 facet(vec3 rip){
      vec3 n=cross(dFdx(vWorld),dFdy(vWorld));
      return normalize(n*inversesqrt(max(dot(n,n),1e-18))+rip+vec3(.00001));
    }
    float edge(float x,float y){float w=max(fwidth(x)*.68,.003);return 1.-smoothstep(y-w,y+w,x);}
  `;function z(D,_,B,i,r,C,g,Y="",j=!1){let P=Math.max(1,Math.round(B));i>16&&(i=Math.max(9,Math.round(i*w))),r>16&&(r=Math.max(8,Math.round(r*w)));let V=new xt.InstancedBufferGeometry,$=new Float32Array(3*(i+1)*(r+1)),q=new Uint16Array(6*i*r),L=0,le=0;for(let I=0;I<=r;I++)for(let H=0;H<=i;H++)if($[L++]=H/i,$[L++]=I/r,L++,H<i&&I<r){let Q=I*(i+1)+H;q[le++]=Q,q[le++]=Q+1,q[le++]=Q+i+1,q[le++]=Q+i+1,q[le++]=Q+1,q[le++]=Q+i+2}V.setIndex(new xt.BufferAttribute(q,1)),V.setAttribute("position",new xt.BufferAttribute($,3));let ee=new Float32Array(P*4),ne=new Float32Array(P*4),ue=Math.imul(v^2654435769,2246822507)>>>0;for(let I=0,H=0;I<P;I++,H+=4)ee[H]=T(),ee[H+1]=T(),ee[H+2]=T(),ee[H+3]=T(),ne[H]=T(),ne[H+1]=T(),ne[H+2]=(I+.5)/P,ne[H+3]=I;v=ue,V.setAttribute("variationA",new xt.InstancedBufferAttribute(ee,4)),V.setAttribute("variationB",new xt.InstancedBufferAttribute(ne,4)),V.instanceCount=P;let fe=new xt.ShaderMaterial({name:"Hydro \xB7 "+D,uniforms:x,transparent:!j,side:xt.DoubleSide,depthWrite:j,toneMapped:!1,vertexShader:b+Y+`
      attribute vec4 variationA,variationB;
      void main(){
        float a=variationA.x,b=variationA.y,c=variationA.z,d=variationA.w;
        float e=variationB.x,f=variationB.y,i=variationB.z,j=variationB.w;
        float t=seconds,u=position.x,v=position.y;
        vec2 q=position.xy*2.-1.;
        vec3 p=vec3(0.);
        uv0=q;flow=position.xy;
        pInfo=vec4(a,b,c,1.);
        vec2 size=vec2(0.);
        vec3 velocity=vec3(0.,1.,0.);
        ${C}
        elongation=sat(1.-size.x/max(size.y,.0001));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        vec2 dir=(modelViewMatrix*vec4(velocity,0.)).xy;
        dir/=max(length(dir),.00001);
        mv.xy+=mat2(dir.y,-dir.x,dir.x,dir.y)*(q*size)*length(modelViewMatrix[0].xyz);
        vWorld=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*mv;
      }`,fragmentShader:b+F+`
      void main(){
        float t=seconds;
        vec2 q=uv0;
        float alpha=pInfo.w;
        vec3 col=pearl();
        ${g}
        if(alpha<.002) discard;
        gl_FragColor=vec4(max(col,vec3(0.)),sat(alpha));
        #include <colorspace_fragment>
      }`});fe.forceSinglePass=!0;let y=new xt.Mesh(V,fe);y.name="Hydro \xB7 "+D,y.renderOrder=_,y.frustumCulled=!1,s.add(y)}let O=`
    // Signed distance to an elongated droplet with a tapering tail.
    float stretch=elongation;
    vec2 local=q;
    local.x+=stretch*(pInfo.y-.5)*.24*(1.-q.y*q.y);
    local.y-=.075*stretch;
    local.x*=1.+stretch*(.21-.48*local.y);
    float sdf=length(local)-(.845-.041*stretch);
    float aa=clamp(fwidth(sdf)*.59,.035,.68);
    float coverageMask=1.-smoothstep(-aa,aa,sdf);
    vec2 lens=local*1.16;
    float height=sqrt(max(0.,1.-dot(lens,lens)));
    float rim=pow(1.-height,2.4);
    vec2 glint=lens-vec2(-.29,.35);
    vec2 caustic=lens-vec2(.28,-.43);
    float gleam=exp(-dot(glint,glint)*16.)+exp(-dot(caustic,caustic)*9.)*.58;
    vec3 lensColor=mix(tint*.24,pearl(),.25+.42*pInfo.y+.31*rim);
    lensColor+=pearl()*(gleam*2.65+.54*rim+.09*stretch);
    col=mix(lensColor*mix(sunColor,vec3(1.),.43),tint*1.53+light*(.67*pInfo.z+gleam),hot);
    alpha*=coverageMask*(.57+.29*height+.35*rim+.22*gleam);
  `,ie=`
    float r2=dot(q,q);
    if(r2>=1.||alpha<.004)discard;
    vec2 m=q*vec2(1.7,2.1)+flow*37.-vec2(.13,.41)*t;
    float curl=FB(m*1.51+vec2(.29*t,12.));
    float vapor=V(m+vec2(curl,1.-curl)*1.8);
    float body=smoothstep(.18,.84,vapor+.17-.52*r2);
    float edgeLight=pow(sat(.47+curl-.51*vapor),4.);
    col=mix(pearl()*.51,light,.39*vapor+.38*edgeLight);
    col=mix(col,tint*.74,hot);
    col*=mix(sunColor,vec3(1.),.37+.63*hot);
    alpha*=body*sat(1.-r2)*.61;
  `;function ae(D,_,B,i=""){z("skimming spray",8,D*n,1,1,`
      float age=fract(a+t*(.57+.32*c));
      vec2 dir0=polar(tau*b);
      p.xz=dir0*(.33+age*(.78+e))*${_.toFixed(3)}+breeze*age*age*.24;
      p.y=.12+age*(.23+1.24*f)*${B.toFixed(3)};
      size=vec2(.4+.98*age,.46+.73*age)*(.65+.57*d);
      p.xz+=.18*polar(tau*c+.39*t)*bell(age)*detail;
      pInfo.w=.38*life(age)*(.49+.51*f)*inversesqrt(max(1.,coverage));
      velocity.xy=polar(b*tau+t*(d-.5));
      flow=vec2(b,d);
      ${i}
    `,ie)}function N(D,_,B=!1){z("runoff & reflections",1,1,56,56,`
      p.xz=q*${D.toFixed(3)};
      flow=p.xz;
      float r=length(p.xz);
      p.y=.042+.04*sin(r*15.-t*6.)*exp(-r*.53)+.013*cos(p.x*7.+p.z*3.-t*1.9);
      p.y+=.012*(V(p.xz*4.+.72*t)-.5);
    `,`
      float r=length(q);
      vec2 m=flow*vec2(2.1,4.8)-breeze*t*.042;
      float d=length(flow);
      float sc=FB(m*.43+4.)-.5;
      float rim=r+sc*.31+.062*N(m*2.);
      vec2 front=normalize(flow+.001)*sin(d*16.-t*6.+1.9*sc);
      float rough=V(m+front*.17+vec2(.33,-.74)*t);
      float wet=FB(m*4.-vec2(.14,.28)*t);
      vec2 warp=vec2(rough-.5,wet-.5)*vec2(.21,.33);
      vec3 up=normalize(vec3(warp.x+.057*front.x,1.,warp.y+.116*front.y));
      float foam=smoothstep(.55,.82,.39*rough+.61*wet+.17*exp(-d*d*.46));
      float strand=abs(rim-.825+.061*(wet-.5));
      float edgeFoam=(1.-smoothstep(.0,.076,strand))*(.36+.72*rough);
      float inside=1.-smoothstep(.74,.97,rim);
      float froth=suds(flow*9.7+.17*front+warp+vec2(.42,.18)*t,.66*foam+edgeFoam);
      col=material(up,.32+.44*inside,${B?".11":"1."}*froth,rough);
      col+=pearl()*.083*smoothstep(.42,.64,wet)*(1.-smoothstep(.64,.74,wet));
      col*=mix(vec3(1.),vec3(.59,.71,.76),clearWater*(1.-sat(froth)));
      if(code==4.){
        col=mix(deep*.24,tint*.42,sat(.16+.51*wet+.25*rough));
        col+=light*.15*pow(sat(rough+.24*foam),5.);
        inside*=.52+.46*rough;
      }
      alpha*=inside*${_.toFixed(3)};
    `)}function W(D,_,B=""){z("capillary waves",3,D,1,1,`
      float age=fract(a+t*(.58+.21*b));
      float radius=(.18+age*${_.toFixed(3)});
      vec2 origin=vec2(0.);
      float force=.94;
      ${B}
      p.xz=origin+q*radius;
      p.y=.059+.004*b;
      pInfo=vec4(age,b,c,force*life(age));
    `,`
      float r=length(q);
      vec2 m=(vWorld.xz-breeze*t*.024);
      float n=FB(7.5*m)-.5;
      float age=pInfo.x;
      float wav=r+.018*n*detail;
      float center=wav-.77;
      float taper=exp(-106.*center*center);
      float w=sin(center*64.+n*.42);
      float breakage=.34+.65*FB(m*4.+.11*t);
      float hi=smoothstep(-.14,.86,w)*taper;
      float spec=pow(sat(hi*1.3),2.);
      float lens=pow(sat(.47+.57*w),2.);
      col=mix(tint*.054,pearl(),lens)*sunColor;
      col+=light*.53*spec*breakage;
      alpha*=breakage*(.28*taper+hi*.67);
    `)}function U(D){let _=m(60,61,492,428),B=m(173,174,206,902),i=B?1:D?a===57?4200:8400:_?1400:a===51?7400:14200,r=n*(c?.41:1);!c&&!D&&(!S||B)&&N(B?2.54:4.7,B?.79:.58,!0);let C=`
      vec2 gust=breeze*.57;
      if(code==53.||code==58.||code==59.)gust+=vec2(3.2,.25);
      float speed=${D?".112+.132*d":_?".81+.43*b":B?"1.":"1.12+.92*b"};
      float age=fract(a+t*speed);
      vec2 ground=(vec2(b,c)-.5)*vec2(22.,20.);
    `;if(D){z("drifting flakes",10,i*r,1,1,C+`
        p.xz=ground+gust*(age-.5)*3.1;
        p.xz+=polar(b*tau+t*(1.7+d))*(.13+.44*e)*detail;
        p.x+=.22*sin(3.7*age+b*14.+t*.73)*detail;
        p.y=.018+10.*(1.-age);
        if(code==59.)p.y*=.18;
        velocity=vec3(gust.x*.62+cos(t*3.+c*tau),-1.6-d*1.7,gust.y*.51);
        float nearBlur=smoothstep(-4.8,-1.6,(modelViewMatrix*vec4(p,1.)).z);
        float width=.007+.022*pow(e,2.6);
        size=vec2(width,width*(1.05+.095*length(gust)))*(1.+nearBlur*4.);
        size.x*=.57+.43*abs(sin(t*(4.+f*4.)+b*tau));
        pInfo=vec4(nearBlur,e,c,life(age)*(.47+.51*e)*(1.-.59*nearBlur));
      `,`
        float r=length(q);
        float b=pInfo.x;
        float sparkle=.72+.27*sin(pInfo.y*77.+t*3.);
        col=mix(tint*.62,light,.46+pInfo.z*.44)*sparkle;
        if(code==69.||code==785.) col*=.24;
        alpha*=(1.-smoothstep(.21*(1.-b),1.,r));
      `),!c&&m(58,59,500,957)&&ae(95,5.3,1.4,"pInfo.w*=.66;");return}let g=v;!c&&!B&&!S&&z("landing impacts",3,760*r,1,1,C+`
      float age2=age/.43;
      if(age2>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      p.xz=ground*.59+q*(.026+.30*age2);
      p.y=.057;
      pInfo=vec4(age2,b,f,.71*life(age2));
    `,`
      float d=length(q)-.7;
      float rim=exp(-132.*d*d)+.53*exp(-136.*(d+.23)*(d+.23));
      col=mix(tint*.23,light,.71);
      alpha*=rim*(.45+.49*q.y);
    `),v=g,z("wind-driven rain",9,B?1:i*r,1,1,C+`
      float z=age;
      if(j<floor(2200.*coverage*mix(1.,.41,extra)+.5))ground*=.59;
      p.xz=ground+gust*(age-1.)/speed;
      p.y=11.*(1.-age)+.012;
      if(extra>.5&&code==642.){p.xz*=.17;p.y*=.54;}
      velocity=vec3(gust.x,-11.*speed,gust.y);
      float strength=.48+.51*f;
      float w=.0044+.0048*e;
      float l=.062+.17*f;
      ${a===51?"l*=.48;strength*=.62;":""}
      ${m(368,595)?"l*=2.6;w*=2.4;":""}
      ${_?`
        z=min(1.,age/.73);p.y=10.*(1.-z)+.025;
        if(age>.73){
          float rebound=(age-.73)/.27;
          p.y+=bell(rebound)*(.14+.69*c);
          p.xz+=polar(a*tau)*rebound*.37;
        }
        w=(code==61.?.043:.019)*(.61+f);l=w*(1.+step(.73,age)*.19);
        if(code==492.)l*=5.;
      `:""}
      ${B?`
        age=fract(t);
        p.xz=gust*.054*(age-1.);p.y=5.1*(1.-age*age)+.04;
        w=.054;l=.064+.1*age;
      `:""}
      size=vec2(w,l);
      pInfo=vec4(age,b,c,strength*smoothstep(.0,.08,age));
    `,_||B?O:`
      float d=abs(q.x+.08*(1.-q.y*q.y));
      float w=sat(1.2-d*1.7);
      float trail=(1.-q.y*q.y)*(.63+.36*q.y);
      col=mix(tint*.54,light,.42+.45*pInfo.y);
      col=mix(col,tint*1.7+light*pInfo.z,hot);
      alpha*=w*trail*.81;
    `),!c&&!S&&(v=g,B&&W(1,2.9,"age=fract(t);radius=.12+age*2.65;"),z("rebounding spray",7,B?156:2200*r,1,1,C+`
        float z=age/.24;
        ${B?"z=fract(t-.12*a)/.43;ground=vec2(0.);":""}
        vec2 bounce=polar(b*32.)*(.06+c*.18);
        p.xz=ground*.59+bounce*z;
        p.y=.032+bell(z)*(.028+.19*e);
        velocity=vec3(bounce.x,.34*(.5-z),bounce.y);
        size=vec2(.006+.004*d,.014+.021*f)*${B?"1.8":"1."};
        pInfo.w=life(z)*.86;
      `,O)),!c&&a===55&&z("lens refraction",12,73,1,1,`
        float z=fract(a+t*(.086+.12*b));
        vec4 lens=vec4((vec2(b,1.-z)-.5)*vec2(2.55,1.66)+.014*polar(t*1.6+c),-2.,1.);
        p=(inverse(modelViewMatrix)*lens).xyz;
        size=vec2(.027,.041)*(.34+c);
        pInfo.w=life(z);
      `,`
        float r=length(q);
        col=light*(.28+1.3*exp(-20.*dot(q-vec2(-.12,-.52),q-vec2(-.12,-.52))));
        alpha*=.63*exp(-60.*(r-.69)*(r-.69))+.08*edge(r,.65);
      `)}function E(D,_){z("basalt and river stones",0,[80,64,49,32][h],26,18,`
      const float W=${D.toFixed(3)},H=${_.toFixed(3)};
      float side=mod(j,2.)<.5?-1.:1.;
      vec3 center,extent;
      if(j<1.){
        center=vec3(0.,H*.44,-1.92);
        extent=vec3(W*1.14,H*.54,1.21);
      }else if(j<9.){
        float row=floor((j-1.)*.5);
        float h=H*(1.019-.173*row+.117*c-.084*sin(a*7.+row));
        center=vec3(side*(W*(.89+.12*a)+.46+.47*row),h*.43,-1.45+.53*row);
        extent=vec3(.59+.33*d,h*.58,1.18+.41*e);
      }else if(j<19.){
        center=vec3((a-.5)*W*1.9,H*(.14+.59*b),-.72);
        extent=vec3(.48+.45*c,.32+.77*d,.23+.41*e);
        if(code==155.&&j<13.){
          center=vec3(side*.81,2.23,-.33);extent=vec3(1.13,.77,1.11);
        }
      }else if(j<31.){
        float offset=floor((j-19.)*.5)*.51;
        center=vec3(side*(W+.83+1.33*a),.12+.36*d,-.48+offset);
        extent=vec3(.58+c*.69,.47+b*.86,.57+e*.72);
      }else{
        float bank=a*2.7;
        center=vec3(side*(W+.14+bank),.14*e,1.34+.5*bank+2.01*(b-.5));
        extent=vec3(.14+c*.53,.12+b*.31,.22+d*.36);
      }
      float angle=tau*u,latitude=q.y*1.570796;
      vec3 local=vec3(cos(angle)*cos(latitude),sin(latitude),sin(angle)*cos(latitude));
      // Rounded edges on slate strata, independent of the time sample.
      local=sign(local)*pow(abs(local),vec3(.56+.19*c,.49,.59));
      float splits=V(local.xy*vec2(2.4,4.)+local.z+vec2(j*21.1,a));
      float flake=N(local.yx*vec2(19.,3.7)+local.z+f*62.);
      local*=.97+.19*(splits-.5)+.058*(flake-.5);
      local.x+=local.y*(.24*d-.12);
      local.y+=local.x*(.13*e-.08);
      p=center+local*extent;
      pInfo=vec4(local.y,j,splits,1.);
    `,`
      vec3 normal=facet(vec3(0.));
      vec2 uv=vec2(vWorld.x+vWorld.z*.53,vWorld.y-.17*vWorld.x+.14*vWorld.z);
      uv+=.16*vec2(FB(uv*1.73+8.1),FB(uv*1.92+74.9));
      float rock=V(uv*vec2(3.2,5.9)+pInfo.y*2.1);
      float strata=FB(uv*vec2(6.7,22.4)+rock*1.2);
      float grit=N(uv*vec2(31.,46.));
      float chisel=smoothstep(.22,.74,rock*.56+grit*.17+strata*.27);
      float up=sat(normal.y*.78+.32);
      float moss=smoothstep(.53,.81,rock+.32*up-.09*abs(vWorld.y))*(1.-hot);
      float direct=sat(dot(normal,normalize(vec3(-.64,.57,.53))));
      float ao=smoothstep(-.06,.86,vWorld.y)*(.63+.37*sat(pInfo.x+.37));
      vec3 slate=mix(vec3(.016,.023,.032),vec3(.15,.16,.17),chisel*(.43+.4*strata));
      slate=mix(slate,vec3(.031,.047,.029),moss);
      vec3 eye=normalize(cameraPosition-vWorld);
      vec3 halfV=normalize(eye+vec3(-.47,.72,.54));
      float sheen=pow(sat(dot(normal,halfV)),19.)*strata*.15;
      float shadow=.49+.47*smoothstep(.22,.91,pInfo.z);
      float wet=sat(1.4-abs(vWorld.x)*.34);
      col=(slate*(.29+direct*.6+.56*up)+sheen*wet)*sunColor*(.29+.79*ao)*shadow;
      col+=wet*tint*.014*(.34+strata)+hot*wet*tint*.18;
      col+=pearl()*.013*smoothstep(.49,.91,grit)*up*up*(.21+strata);
      col+=hot*mix(tint,light,.41)*.32*wet*exp(-48.*abs(strata+.37*rock-.94));
    `,"",!0)}function oe(){let D=m(175,186,187,189,190,640)?.24:m(152,176)?.83:m(45,486)?1.21:m(179)?2.4:1.88,_=m(45,175,186,187,189,190,640)?3.82:4.83,B=D<.48,i=!c&&m(151,152,155,157);i&&E(D,_);let r=D.toFixed(3),C=_.toFixed(3),g=`
      vec3 sheet(float u,float f,float offset,float t){
        float x=u*${r};
        float edgeNoise=.07*sin(x*7.+t*.75)+.034*sin(x*16.-t);
        float y=${C}*(1.-f*f)+edgeNoise*(1.-f);
        float dist=f*(.93+.26*sin(x*4.8+.42*t))+.19*f*f;
        float speed=sin(x*15.+t*.42)+.48*cos(28.*x+.9*t);
        vec2 lateral=vec2(x,-.61+dist+speed*.039+offset);
        lateral+=f*f*(vec2(.09*sin(x*4.+t),speed*.085)*detail+breeze*.068);
        ${i?`
          // A shallow headrace turns into an accelerating fall. Most flow
          // enters at the centre, then splits around protruding shale.
          float lip=smoothstep(.0,.24,f);
          float forks=.67*sin(x*3.47)+.32*sin(x*6.37+1.64);
          float shift=-.29+.25*forks;
          lateral.x=x*(.88+.27*f*f)+shift*(1.-.84*f)+.17*forks*f;
          lateral.x+=breeze.x*.052*f*f+.037*speed*f*detail;
          lateral.y=-1.42+1.41*lip+1.03*f+.27*forks+.11*speed+offset;
          lateral.y+=breeze.y*.056*f*f+detail*.082*sin(x*9.+f*12.-t*3.);
          y=${C}*(1.-f*f)+(.17*forks+edgeNoise)*(1.-f);
          if(code==155.){
            lateral.y+=.36*smoothstep(.45,.65,f);
            lateral.x+=.38* sin(2.91*x)*smoothstep(.52,.78,f);
          }
        `:""}
        if(code==179.)lateral=polar(u*3.14159)*(1.3+dist*.43+offset);
        return vec3(lateral.x,y,lateral.y);
      }`;N(Math.max(D+1.85,2.85),.84),z("turbulent curtain",5,h===3?1:2,B?26:96,54,`
      float x=q.x;
      float z=1.-v;
      p=sheet(x,z,j*.085,t);
      vec2 m=vec2(x*${r}*4.+j*4.,(z-t*.75)*4.);
      float bulge=V(m);
      p.z+=(bulge-.5)*(.17+.18*z);
      p.x+=(FB(m+19.)-.5)*.11*z;
      p.y+=.065*(bulge-.5);
      flow=vec2(x*${r},z);
      pInfo=vec4(u,z,j,1.);
    `,`
      float z=pInfo.y;
      float x=flow.x+6.8*pInfo.z;
      float now=z-t*.80;
      vec2 base=vec2(x*4.4,now*2.7);
      float chop=FB(base+vec2(.0,.27*t));
      float warp=(FB(base*.62)-.5)*(.108+.254*z*z)*detail;
      float stream=x+warp;
      float lush=V(vec2(stream*8.6,now*2.3));
      float threads=FB(vec2(stream*37.,now*3.8));
      float silk=N(vec2(stream*117.,now*6.));
      float column=V(vec2(stream*3.6,.47*t+z*2.));
      float current=FB(vec2(stream*10.,now*11.));
      float foam=smoothstep(.22,.77,.44*threads+.14*silk+.24*lush+.18*current+.27*z*z*z-.16);
      float reflectance=.47*threads+.23*silk+.3*lush;
      vec3 normal=facet(vec3((threads-.5)*1.6,(silk-.5)*.3,(chop-.5)*.6));
      float impact=smoothstep(.77,1.,z+warp*.18);
      float net=suds(vec2(stream*12.,now*19.),foam*.76+impact*.31);
      col=material(normal,1.-column,net,reflectance);
      col*=.52+.71*chop+.39*lush;
      col+=pearl()*.25*pow(sat(threads+.09*silk),4.);
      float outline=abs(q.x)+.28*(lush-.46)+z*.15*(chop-.5);
      float band=smoothstep(.21,.57,column*.68+.32*threads);
      alpha*=band*(1.-smoothstep(.76,1.,outline))*smoothstep(.0,.155,z+warp*.37);
      alpha*=.81+.16*foam;
      ${i?`
        float split=abs(q.x+.12*sin(5.*q.x+.22*t)-.066*warp);
        float lip=.22+.12*sin(q.x*4.+.3)+.082*(chop-.5);
        float core=(1.-smoothstep(.53,.91,split-.27*z*z+.14*(lush-.5)));
        float inlet=smoothstep(.015,.19,z+lip*.22+warp*.13);
        float cleft=sin(flow.x*8.15+1.7*warp)+.59*cos(flow.x*12.3+.39*t);
        float thin=smoothstep(-1.28,-.43,cleft+.55*(lush-.5)+z*z*.64);
        float wisps=smoothstep(.27,.73,lush*.49+threads*.31+chop*.2);
        float plume=smoothstep(.48,.97,z+.35*(current-.54));
        float crown=(1.-smoothstep(.02,.17,abs(z-lip)))*wisps;
        float scatter=.27*wisps+.23*crown+.27*plume+.095*silk;
        alpha*=inlet*core*(.075+.92*thin)*(.79+.33*plume);
        col*=vec3(.87,.86,.81)*(.65+.53*wisps);
        col+=pearl()*scatter*mix(.12,.43,smoothstep(.25,.68,column))*(1.-hot);
      `:""}
    `,g),z("accelerating spray",6,(B?970:3900)*n,1,1,`
      float z=fract(a+t*(.72+.29*c));
      float x=(b-.5)*2.;
      p=sheet(x,z,.13+(d-.5)*(.28+z*z*.81),t);
      p.x+=.45*(e-.5)*z*z;
      p.y+=.086*(b-.5);
      float radius=(.003+.011*f*f);
      velocity=vec3(.18*breeze.x*z,-.24-8.*z,1.+.18*breeze.y);
      size=vec2(radius,.021+.11*z*(.37+f));
      pInfo=vec4(z,c,b,life(z)*(.22+.58*e));
      ${i?`
        float jet=(.46+.54*smoothstep(-1.24,.33,sin(x*8.15)+.43*cos(x*12.3)));
        pInfo.w*=jet*(1.-smoothstep(.6,.98,abs(x)-z*z*.19))*smoothstep(.05,.34,z);
        size.y*=.59;
      `:""}
    `,`
      float w=exp(-4.3*q.x*q.x)*max(0.,1.-q.y*q.y);
      col=mix(pearl()*.62,light,.53+.27*pInfo.y);
      alpha*=w;
    `,g),z("impact jets",7,(B?800:2050)*n,1,1,`
      float age=fract(a+t*(.96+.83*d));
      vec2 dir0=polar(b*tau*7.);
      float depth=(.61+2.*f)*age;
      p=sheet(c*1.98-.99,1.,.04,t);
      p.xz+=dir0*depth*.68+age*age*breeze*.1;
      p.y=.077+bell(age)*(.14+.94*e*e);
      velocity=vec3(dir0.x,(1.-2.*age)*e*4.,dir0.y);
      size=vec2(.005+.013*b*b,.009+.04*abs(1.-2.*age)*e);
      pInfo.w=.92*life(age);
    `,O,g),i&&(z("foam undercut",6,1,71,27,`
        p=sheet(q.x,1.,.04,t);
        p.z+=q.y*1.19;
        vec2 p0=vec2(p.x*3.2,p.z*4.8-t*2.2);
        float billow=V(p0);
        p.y=.078+bell(v)*bell(u)*(.14+.53*billow);
        flow=p0;
      `,`
        float fluff=V(flow*1.36);
        float fleck=FB(flow*4.72+fluff);
        float mask=length(q*vec2(.93,1.03))+.16*(fleck-.5);
        col=mix(material(facet(vec3(fluff-.5,.02,fleck-.5)),.31,.54,fluff),pearl(),.38*fleck);
        alpha*=smoothstep(.17,.71,.55*fluff+.45*fleck)*(1.-smoothstep(.54,.96,mask));
      `,g),ae(36,.69,1.73,"p.z+=1.46;p.x+=(a-.5)*"+(D*1.49).toFixed(3)+";pInfo.w*=.51;"),ae(24,.37,1.14,"p.z+=.79;p.x+=(a-.5)*"+(D*1.81).toFixed(3)+";p.y+=1.17+1.31*d;pInfo.w*=.23;"),ae(17,.53,.54,"p.y+="+_.toFixed(3)+"-.25;p.x+=(a-.5)*"+(D*1.24).toFixed(3)+";pInfo.w*=.21;")),ae(B?21:53,.87,1.3,"p.z+=.59;p.x+=(a-.5)*"+(D*1.6).toFixed(3)+";")}function X(){let D=m(171,172,720,872),_=m(172,346,583),B=D?2.27:_?1.42:1.22,i=_?2.27:D?3.77:4.59,r=D?10:17,C=`
      vec3 pour(float index,float z,float dispersion,float scale,float t){
        float angle=index*tau;
        float phase=index*13.+t*1.91;
        vec2 dir=polar(angle+t*.055);
        float gain=.73+.18*cos(index*31.4)+.09*sin(phase);
        float peak=${i.toFixed(3)}*gain*scale;
        if(index<.001)peak=${i.toFixed(3)}+.19*cos(2.7*t);
        float reach=index<.001?.06:${B.toFixed(3)}*(1.+.13*cos(3.*phase*.11));
        float scatter=.27*dispersion*z;
        vec2 lateral=dir*(reach*(.041+z)+scatter)+breeze*z*z*.107;
        float ch=sin(z*22.-t*9.+index*32.)*.48+.26*cos(index*77.+z*28.-t*16.);
        float distortion=.054*ch*detail;
        lateral+=vec2(distortion,.037*sin(phase-19.*z));
        if(code==172.)lateral.x+=z*1.34;
        if(code==200.)peak*=1.32;
        float y=.051+bell(z)*peak;
        if(code==200.)y=z*peak*1.48;
        return vec3(lateral.x,y,lateral.y);
      }`;N(3.43,.9),z("refractive jets",4,r,h<2?11:7,96,`
      float row=j/${r.toFixed(2)};
      float age=v;
      p=pour(row,age,0.,1.,t);
      vec3 forward=normalize(pour(row,age+.002,0.,1.,t)-pour(row,age-.002,0.,1.,t)+1.e-6);
      vec3 side=normalize(cross(forward,vec3(.413,.021,.904)));
      vec3 up=cross(forward,side);
      float arc=u*tau;
      float w=(j<.5?.083:.048)*(1.-.41*v);
      float scatter=(N(vec2(sin(arc)*5.+row*82.,(age-t*.67)*22.))-.5)*.37;
      p+=(side*cos(arc)+up*sin(arc))*w*(1.+scatter+.56*bell(age));
      flow=vec2(u,age-t*.67);
      pInfo=vec4(row,age,scatter,1.);
    `,`
      float age=pInfo.y;
      float n=FB(flow*vec2(4.,33.));
      float fine=N(flow*vec2(18.,111.));
      vec3 normal=facet(vec3(n-.5,fine-.5,.12)*.77);
      float foam=smoothstep(.42,.79,.66*n+.25*fine+.23*age);
      col=material(normal,.24+.19*n,suds(flow*vec2(4.,54.),foam*.72),n);
      alpha*=.77*smoothstep(.0,.23,n-.5*age*age+.2);
    `,C),z("ballistic beads",7,(D?4400:6500)*n,1,1,`
      float row=floor(b*${r.toFixed(2)})/${r.toFixed(2)};
      float age=fract(a+t*(.46+.33*c));
      float dispersion=(f-.5)*3.;
      float scale=.93+.14*e;
      if(d<.28){row=c;dispersion*=2.6;scale=.18+.86*e;}
      p=pour(row,age,dispersion,scale,t);
      p.xz+=polar(d*tau)*(.017+.28*c*bell(age)*detail);
      vec3 next=pour(row,age+.002,dispersion,scale,t);
      vec3 prev=pour(row,age,dispersion,scale,t);
      velocity=(next-prev)*500.;
      float width=.004+.012*c*c;
      size=vec2(width,width+.006*length(velocity)*f);
      pInfo=vec4(age,d,e,life(age)*(.39+.61*e));
    `,O,C),a!==200&&z("jet landing",8,1280*n,1,1,`
        float row=floor(b*${r.toFixed(2)})/${r.toFixed(2)};
        float age=fract(a+t*(1.9+.74*e));
        vec2 lateral=polar(f*tau);
        p=pour(row,1.,.0,1.,t);
        p.xz+=lateral*(.035+age*(.12+.35*d))+breeze*.033*age;
        p.y+=bell(age)*(.044+.28*c*c);
        velocity=vec3(lateral.x,1.32*(1.-2.*age),lateral.y);
        size=vec2(.004+.008*d,.007+.015*abs(1.-2.*age)*e);
        pInfo.w=.78*life(age);
      `,O,C),ae(49,1.16,1.25,"p.y+=.63*bell(age);pInfo.w*=.67;")}function R(){let D=m(301,302,303,309,310,323),_=m(44,162,340,606),B=a===4,i=m(4,14,301,302,303,309,310,323,647),r=_?4.21:D?1.03:m(4,6,14,19,167,178)?1.84:2.73,C=`
      float cycle(float t){return phaseClock;}
      float ridge(float g){
        return .46+.14*sin(9.*g+1.8)+.18*cos(14.*g)+.11*sin(23.*g+3.)+.067*cos(g*31.);
      }
      vec3 arc(float g,float z,float k,float f,float t){
        float peak=${r.toFixed(3)}*(.36+.5*k+.14*sin(g*11.+2.7));
        float r=.17+(1.42+1.66*f)*z;
        // Slender lobes retain their momentum as the surrounding film drains.
        float lobe=pow(sat(.48+.48*cos(g*${_?"6.":"5."}+.3*sin(7.*g)+azimuth)),4.);
        float broken=.11*sin(13.*g+2.)+.071*cos(17.*g+1.);
        peak*=.63+.71*lobe+.23*k+broken;
        r*=1.+.47*lobe+.34*broken+.13*sin(g*3.)+.26*bell(z);
        ${B?"r*=1.24;peak*=1.18;":""}
        vec2 lateral=polar(g)*r+z*z*breeze*.104;
        float y=.051+bell(z)*peak;
        ${D?"lateral.x+=2.2*z-1.; lateral.y*=.32; y+=1.38*(1.-z);":""}
        if(code==4.)lateral+=z*vec2(.72,.19);
        if(code==6.)lateral+=z*vec2(1.09,-.64);
        if(code==162.)lateral.x+=.66*z;
        if(code==606.)y+=1.2*(1.-z);
        return vec3(lateral.x,y,lateral.y);
      }`;N(3.43,D?.46:B?.92:.81),!c&&!D&&!i&&W(3,3.54,"age=sat((phaseClock-.31*i)*1.18);radius=.08+age*3.89;"),z("impact crown",5,1,198,26,`
      float age=cycle(t);
      float g=u*tau;
      float burst=ridge(g);
      float z=age*(.91+.14*burst);
      p=arc(g,z,burst,.52+.2*cos(g*8.),t);
      float uplift=.091*sin(g*5.+v*9.-t*3.)+.08*(N(vec2(p.x*5.,v*7.-t*3.))-.5);
      p.y=.068+(p.y-.068)*(v+.083*bell(v))+uplift*v;
      p.xz*=.56+.51*v-.119*bell(v)+.072*sin(g*17.+v*4.);
      p.xz+=polar(g)*(.14*sin(v*1.81)+.13*cos(v*5.7+3.2*burst))*bell(age);
      p.xz+=polar(g)*.042*sin(37.*g+v*5.)*detail;
      pInfo=vec4(age,v,burst,life(age)*(1.-smoothstep(.41,.78,age)));
      flow=vec2(u*46.,v*3.-t*3.);
    `,`
      float n=FB(flow);
      float f=V(flow*2.7);
      float r=smoothstep(.86,1.,pInfo.y);
      float stress=n*.66+.34*f+.1*r-.23*pInfo.x*pInfo.y;
      float holes=smoothstep(.241,.391,stress);
      float tear=1.-smoothstep(.006,.061,abs(stress-.32));
      float rib=pow(sat(.47+.57*cos(flow.x*3.23+n*3.41)),6.);
      float froth=suds(flow*vec2(1.34,4.15)+n,.49*r+.53*tear+.19*rib+.24*smoothstep(.51,.76,n));
      vec3 normal=facet(vec3(n-.5,f-.5,(n-f))*.85);
      col=material(normal,.18+.39*rib,froth,n);
      col+=pearl()*(.13*tear+.24*r+.33*pow(sat(rib*f),3.));
      float air=smoothstep(.01,.13,1.-pInfo.y+.16*(n-.37));
      alpha*=holes*(.47+.47*air);
      ${i?`
        col=mix(deep*.61,tint*.86,sat(n*.64+.42*r+.31*tear));
        col+=light*.43*(.28*tear+.19*r+.73*pow(sat(rib*f),3.));
      `:`
        float sheen=pow(sat(.47+.54*sin(13.*f+flow.x*.82)),9.);
        col+=pearl()*(.28*sheen*r+.41*tear+.19*sheen*rib);
      `}
    `,C),z("fragmentation",6,Math.round(63*n),1,30,`
      float g=tau*b;
      float age=cycle(t);
      float z=sat(age*(.82+.65*f)-v*(.18+.24*e));
      p=arc(g,z,d,c,t);
      vec3 dv=arc(g,z+.003,d,c,t)-p;
      vec3 tangent=normalize(cross(dv,vec3(.01,.01,1.))+.00001);
      p+=tangent*q.x*(.014+.068*e)*bell(v)*(1.12-age);
      flow=vec2(v*7.,c*57.);
      pInfo=vec4(age,v,f,life(z)*(.47+.46*d)*fadeOut(age));
    `,`
      float n=FB(flow-vec2(t*6.,0.));
      col=material(facet(vec3(n-.5,.2,.11)),.35,.2+.65*n,n);
      alpha*=sat(1.-abs(q.x)*.91)*smoothstep(.16,.58,n+.15-pInfo.x*.46);
      ${i?"col=mix(deep*.34,tint*.85,n)+light*.24*pow(n,5.);":""}
    `,C),!c&&!D&&!i&&h<3&&z("cavity rebound",6,1,29,25,`
      float z=sat((cycle(t)-.19)*1.51);
      float g=u*tau;
      float rise=bell(z);
      float column=${(r*.72).toFixed(3)}*rise;
      float radius=(.16+.63*pow(1.-v,3.)+.12*v*v)*(.81+.19*sin(7.*g+v*5.-t*3.));
      float jet=N(vec2(5.*cos(g)+v*3.,v*12.-z*8.));
      p.xz=polar(g)*radius*(.37+.63*rise)+breeze*.087*v*v*z;
      p.y=.054+v*column*(.96+.12*ridge(g))+.16*v*(jet-.5);
      flow=vec2(u*19.,v*8.-z*8.);
      pInfo=vec4(z,v,jet,life(z));
    `,`
      float stream=V(flow);
      float top=smoothstep(.68,1.,pInfo.y);
      float crack=smoothstep(.12,.43,stream+.14*(1.-top)-.16*pInfo.x);
      float foam=suds(flow*1.63,.18+.41*top+.28*(1.-crack));
      col=material(facet(vec3(stream-.5,pInfo.z-.5,.04)),.34,foam,stream);
      alpha*=crack*.89;
    `,C),B&&z("clay flecks",8,472*n,1,1,`
        float z=sat((cycle(t)-.23*a)*(.96+.76*e));
        float landed=smoothstep(.961,1.,z);
        p=arc(tau*b,z,.39+.8*d,c,t);
        velocity=arc(tau*b,z+.011,.39+.8*d,c,t)-p;
        p.xz+=vec2(.28*(f-.5),.44*(e-.5));
        p.y+=.12*bell(z)*sin(f*tau);
        float w=.017+.073*f*f;
        size=vec2(w*(1.+.87*landed),w*(1.+.62*c-.71*landed));
        velocity=mix(velocity,vec3(0.,1.,0.),landed);
        pInfo=vec4(z,d,f,smoothstep(.0,.13,z)*fadeOut(cycle(t)));
      `,`
        float theta=atan(q.y,q.x+.0001)+pInfo.x*11.+pInfo.y*6.;
        float d=length(q)-.71+.091*sin(theta*5.)+.056*cos(theta*3.);
        float aa=clamp(fwidth(d)*.68,.041,.49);
        float roll=exp(-19.*dot(q-vec2(-.19,.34),q-vec2(-.19,.34)));
        col=mix(deep*.37,tint*.91,sat(.44+.51*q.y+.27*pInfo.y))+.51*roll*light;
        alpha*=1.-smoothstep(-aa,aa,d);
      `,C);let g=v;if(z("separating droplets",8,(D?1240:3600)*n,1,1,`
      float age=cycle(t);
      float z=(age-a*.21)*(.91+.72*e);
      float g=b*tau;
      p=arc(g,z,d,c,t);
      velocity=(arc(g,z+.001,d,c,t)-p)*1000.;
      p+=vec3(c-.5,e-.5,f-.5)*(.051+.14*z);
      float w=.0041+.021*pow(f,4.)+.015*pow(f,22.);
      p.xz+=breeze*.053*z*z;
      size=vec2(w,w+.0036*length(velocity)*b);
      pInfo=vec4(z,c,b,life(z)*fadeOut(age)*(.49+.51*f));
    `,O+(i?"col=mix(deep*.47,tint, .36+.42*pInfo.y)+light*(gleam*.53+.21*rim);":""),C),G&&!D&&!c&&!i){let Y=v;v=g,z("droplet wakes",7,168*n,1,1,`
        float z=(cycle(t)-a*.21)*(.91+.72*e);
        float flight=(z-1.)*3.7;
        if(flight<=0.||flight>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
        p=arc(b*tau,1.,d,c,t);
        p.xz+=vec2(c-.5,f-.5)*.191+breeze*.053;
        p.xz+=q*(.043+.36*flight);
        p.y=.078;
        pInfo=vec4(flight,b,c,.87*life(flight)*fadeOut(cycle(t)));
      `,`
        float d=length(q)-.75;
        float ring=exp(-116.*d*d)+.38*exp(-86.*(d+.3)*(d+.3));
        col=mix(tint*.16,pearl(),sat(.54+q.y*.63))*sunColor;
        alpha*=ring;
      `,C),v=Y}!D&&!i&&ae(32,1.4,1.31,"pInfo.w*=life(phaseClock)*smoothstep(.075,.29,phaseClock);")}function Z(){let D=m(39,159,161,181,185,191,192,414),_=m(475,476,560,596,603,957,963),B=D?.17:_?3.5:a===163?1.21:2.47,i=D?2.36:3.98,r=`
      vec3 sea(float x,float s,float t) {
        float height=${B.toFixed(3)};
        float rise=smoothstep(.11,.84,s);
        float shape=.91+.065*cos(x*2.47-.53*t)+.043*sin(x*5.2+t*1.1);
        float ridge=smoothstep(.69,1.,s);
        float chop=N(vec2(x*4.3,s*13.-1.4*t))-.5;
        float curl=sin(clamp((s-.58)*7.5,0.,3.15));
        // The plunging lip crosses x=0 on phase .68. Its front travels
        // from the negative bank to the positive bank across one cycle.
        float phase=fract(phaseClock-.037*x+1.);
        float swell=.765+.235*cos(tau*(phase-.49));
        float plunge=smoothstep(.49,.68,phase)*(1.-smoothstep(.68,.95,phase));
        float bend=.07*sin(t+x*3.)+.047*cos(t*1.4-x*5.);
        float z=3.72-5.02*s+ridge*2.77+swell*.38+chop*.16*ridge;
        float falls=.18+.807*plunge;
        z+=rise*(.42*sin(tau*(phase-.38))+.62*plunge);
        float face=height*shape*swell*rise*(.56+.51*curl);
        float bank=1.-smoothstep(.46,1.04,abs(x)/${i.toFixed(3)});
        float y=.049+bank*face*(1.-falls*smoothstep(.81,.985,s));
        y+=.13*rise*chop*detail+.054*sin(20.*s-2.7*t)*smoothstep(.0,.3,s);
        z+=bend*rise+sin(x*1.46+t)*.36;
        ${D?`
          z=(.5-s)*7.6;
          y=.11+.035*sin(s*36.-t*3.)+.1*chop+.027*cos(x*5.+t);
          x+=.33*sin(t*.4+z*.76);
        `:""}
        vec2 shear=breeze*(.118*ridge*ridge+.017*rise);
        x+=shear.x;
        z+=shear.y;
        y+=ridge*.054*detail*sin(8.7*x-2.6*t+.6*chop);
        if(code==198.) {x=sign(x)*(.72+abs(x)*.95); y+=1.33*exp(-abs(x)*.91);}
        return vec3(x,y,z);
      }`;N(4.36,.74),z("breaking crest",4,1,108,83,`
      p=sea(q.x*${i.toFixed(3)},v,t);
      flow=vec2(p.x*1.95,v*12.2-t*2.88);
      float front=fract(phaseClock-.037*p.x+1.);
      pInfo=vec4(v,q.x,smoothstep(.47,.68,front)*(1.-smoothstep(.68,.92,front)),1.);
    `,`
      float s=pInfo.x;
      float warp=FB(flow*.53+1.);
      vec2 m=flow+vec2(warp-.5,.11)*.69-breeze*t*.029;
      float n=V(m*2.4);
      float wash=V(m*4.6+warp*2.);
      float micro=N(m*29.3);
      float fine=FB(m*12.7-warp);
      vec2 ripple=vec2(n-.51,wash-.5)*.51+(fine-.5)*.18;
      vec3 normal=facet(vec3(ripple.x,(fine-.5)*.18,ripple.y));
      float white=V(m*1.84+wash);
      float line=smoothstep(.76,.97,s+(wash-.51)*.34);
      float fold=smoothstep(.61,.76,s+.22*warp);
      float broken=smoothstep(.42,.69,n*.38+wash*.38+fine*.18+micro*.06);
      float foam=sat(.87*line+.41*broken+smoothstep(.61,.79,white+(n-.45)*.26)+.24*fold-.27);
      ${D?"foam=.75*broken+smoothstep(.62,.84,white);":""}
      float ledge=abs(s-.823+.041*(n-.5)+.063*(wash-.5));
      float crest=(1.-smoothstep(.004,.053,ledge))*(.38+.51*fine);
      float sheet=suds(vec2(m.x*8.,m.y*3.67)+ripple+vec2(.18,-.21)*t,foam*.74+crest*.45+.29*pInfo.z*line);
      col=material(normal,.58-.33*n+.32*(1.-s),sheet,.37*n+.44*wash+.19*micro);
      col*=.57+.59*white;
      if(clearWater>.5){
        float depth=smoothstep(.1,.77,s);
        vec3 shallow=vec3(.024,.146,.168)*(.46+1.01*wash);
        col=mix(col,shallow,(1.-foam)*.42*depth);
        col+=pearl()*.095*pow(sat(.66+wash-.41*micro),5.)*foam;
      }
      col+=tint*.18*smoothstep(.54,.74,white)*fold;
      float mask=abs(pInfo.y)+.24*(warp-.5)+.1*(n-.5);
      alpha*=smoothstep(.0,.16,s)*smoothstep(.0,.055,1.-s+(wash-.5)*.09)*(1.-smoothstep(.64,1.,mask));
      alpha*=.89+.08*foam;
    `,r),z("wind-borne spindrift",7,(D?1100:4100)*n,1,1,`
      float z=fract(a+t*(.81+.69*e));
      float x=(b-.5)*${(i*1.73).toFixed(3)};
      float s=${D?".08+.87*c":".73+.13*c"};
      p=sea(x,s,t);
      p.z+=z*(.13+1.25*d);
      p.xz+=z*z*breeze*.18+polar(c*tau)*z*.21;
      p.y+=bell(z)*(.074+${D?".16":".85"}*d)-z*z*${D?".06":"1.22"};
      velocity=vec3(.21*breeze.x*z,1.-2.*z,1.15*d);
      float w=.004+.012*f*f;
      size=vec2(w,w+.016*e);
      pInfo=vec4(z,d,e,life(z)*(1.-smoothstep(.3,.5,abs(b-.5))));
    `,O,r),D||ae(63,1.16,1.28,`
      float x=(a-.5)*5.8;
      float front=fract(phaseClock-.037*x+1.);
      float overturn=smoothstep(.47,.68,front)*(1.-smoothstep(.68,.93,front));
      p.x+=x;p.z+=1.65+.65*overturn;
      p.y+=.13+.28*overturn;pInfo.w*=.42+.91*overturn;`)}return(e==="rain"||e==="snow")&&U(e==="snow"),e==="waterfall"&&oe(),e==="splash"&&R(),e==="fountain"&&X(),e==="wave"&&Z(),e==="ripple"&&(c||N(3.48,.93),c&&t.sourceKind==="rain"?W(137*n,.36,"origin=vec2(c-.5,d-.5)*7.1;force=.32;"):c&&t.sourceKind==="waterfall"?W(17,1.6,"origin=vec2(2.42*(c-.5),.44+.4*b);force=.32;"):W(c?3:6,c?2.62:3.47,c?"force=.43;":"age=fract(t*.61-i);radius=.069+age*3.75;force=.76;"),!c&&m(5,160,164,174,518,541,627)&&z("droplet rebound",7,465*n,1,1,`
        float z=fract(t*1.22-.061*b);
        vec2 off=polar(d*tau);
        p.xz=off*z*(.32+.81*b)+breeze*.014*z;
        p.y=.06+bell(z)*(.07+.51*c*c);
        velocity=vec3(off.x*.45,1.-2.*z,off.y*.45);
        size=vec2(.007+.009*e,.016+.018*f);
        pInfo.w=life(z);
      `,O)),(D,_=0,B=0)=>{x.seconds.value=D;let i=D/(t.duration||4);x.phaseClock.value=t.loop?i%1:Math.min(1,i),x.breeze.value.set(_,B)}}import*as Ne from"three";function is(s=0){return`
    uniform float realmCode, realmDepth;
    float rh(vec2 p){
      vec3 z=fract(p.xyx*vec3(.11369,.13787,.10987));
      z+=dot(z,z.yzx+19.19);
      return fract((z.x+z.y)*z.z);
    }
    float rn(vec2 p){
      vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(rh(i),rh(i+vec2(1,0)),f.x),mix(rh(i+vec2(0,1)),rh(i+1.),f.x),f.y);
    }
    float rf(vec2 p){
      float a=0.,g=.53;
      for(int i=0;i<${s>=2?3:5};i++){
        a+=rn(p)*g;g*=.51;
        p=mat2(1.63,-1.23,1.23,1.63)*p+1.53;
      }
      return a;
    }
    mat2 rRot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    float rStar(vec2 p){
      vec2 uv=fract(p)-.5;
      float rnd=rh(floor(p));
      return smoothstep(.83,1.,rnd)*exp(-dot(uv,uv)*(89.+119.*rnd));
    }
    vec3 otherWorld(vec2 uv,vec2 eyeShift,float tm,vec3 ink,vec3 tint,vec3 core){
      float choice=realmCode;
      vec2 drift=clamp(eyeShift,vec2(-1.3),vec2(1.3))*realmDepth;
      vec2 farPlane=uv-drift*.46;
      float parallax=realmDepth;
      vec2 sheet=rRot(-.47)*farPlane;
      float gas=rf(sheet*vec2(1.8,4.2)+vec2(.042*tm,4.2));
      float streak=abs(sheet.y+.16-.28*gas);
      vec3 dust=mix(tint,core,clamp(gas*.94,0.,1.));
      vec3 sky=vec3(.002,.003,.011)+ink*.065+pow(gas,3.8)*mix(tint,vec3(.49,.12,.87),.32)*1.75;
      sky+=dust*(.08+gas)*exp(-streak*(5.2+gas*2.7))*rf(sheet*7.);
      float stars=rStar(farPlane*23.)+rStar(farPlane*61.+74.2)*.7;
      sky+=mix(vec3(.8,.87,1.),core,.33)*stars*2.7;
      vec2 u=uv-.29*drift;
      if(choice<1.5){
        // A ringed planet, diffuse terminator and a distinct near moon.
        vec2 center=vec2(.026+.13*sin(.17*tm),.19+.041*cos(.3*tm));
        vec2 planet=u-center;
        float radius=.404;
        float dis=length(planet);
        vec2 qplanet=rRot(-.33)*planet;
        vec2 belt=qplanet*vec2(1.,4.7);
        float br=length(belt);
        float lines=smoothstep(.467,.5,br)*(1.-smoothstep(.72,.76,br))*(.21+.53*rn(vec2(br*113.,5.))+.18*sin(br*249.));
        vec3 ring=vec3(.91,.55,.31)+core*.36;
        if(qplanet.y>=0.)sky+=ring*lines;
        float atmosphere=exp(-abs(dis-radius)*48.);
        sky+=core*.44*atmosphere;
        if(dis<radius){
          vec3 n=vec3(planet/radius,sqrt(max(0.,1.-dis*dis/(radius*radius))));
          float sunny=dot(n,normalize(vec3(-.72,.44,.03)));
          float terrain=rf(vec2(n.x*3.+tm*.052+n.z,12.*n.y+1.7*gas));
          float zones=.5+.5*cos(n.y*24.+terrain*7.);
          vec3 albedo=mix(tint*.35+ink*.13,vec3(1.,.51,.19)+.2*core,.66*zones+.31*terrain);
          sky=albedo*(.025+1.24*max(.0,sunny))+(.3*core+tint*.4)*pow(1.-n.z,2.1);
          sky+=atmosphere*.78*core;
        }
        if(qplanet.y<0.)sky+=ring*lines;
        float moon=length(uv-.125*drift-vec2(.32+.045*sin(tm*.7),-.24));
        sky=mix(sky,ink*.035,1.-smoothstep(.082,.091,moon));
        sky+=core*.56*exp(-abs(moon-.087)*114.);
      }else if(choice<2.5){
        // A three-plane citadel and its reflection in water.
        vec2 q=u;
        float water=1.-step(-.29,q.y);
        if(water>.5)q=vec2(q.x+.026*sin(74.*q.y+tm*2.5),-.58-q.y+.031*rn(vec2(q.x*24.,q.y*171.-tm)));
        float sun=length(q-vec2(-.096,.18));
        sky+=vec3(1.3,.55,.13)*exp(-abs(q.y-.01)*4.3);
        sky+=vec3(1.,.78,.44)*(1.54*(1.-smoothstep(.224,.23,sun))+.92*exp(-sun*4.));
        for(int i=0;i<3;i++){
          float fi=float(i);
          vec2 pos=q+drift*(fi*.091);
          float xx=pos.x*(13.-fi*4.);
          float height=.58*pow(rh(vec2(floor(xx),fi+4.)),3.)+.32*exp(-abs(xx+.5)*.8)-.25-.07*fi;
          float col=abs(fract(xx)-.5);
          float y=pos.y-height;
          float block=max(col-.36,max(y-.012,y-.065+col*.54));
          float roof=max(col-.185,y-.19+col*.89);
          float tip=max(col-.025,y-.25);
          float mountain=pos.y+.215+.098*fi-.18*rn(vec2(pos.x*8.,fi))-.032*rn(vec2(pos.x*31.,fi));
          float land=1.-smoothstep(-.006,.002,min(mountain,min(block,min(roof,tip))));
          float windows=step(.73,fract(pos.y*47.))*step(.6,fract(xx*3.))*step(.42,rh(floor(vec2(xx*3.,pos.y*47.))));
          sky=mix(sky,.025*ink+vec3(.044,.018,.062)*(2.2-fi)+vec3(1.,.43,.2)*windows*.6,land);
        }
        sky*=1.-water*(.38+.28*rn(vec2(q.x*11.,q.y*190.)));
      }else{
        // Event horizon surrounded by advected streams and receding light.
        vec2 d=uv-drift*.235;
        float rad=length(d);
        float a=atan(d.y,d.x);
        vec2 path=rRot(2.8*log(.08+rad)-.72*tm)*d/(rad+.14);
        float field=rf(path*6.+.15*tm);
        float line=pow(.5+.5*cos(rad*67.-tm*5.7+field*11.),4.);
        sky+=mix(core,tint,field)*exp(-abs(rad-.348)*7.4)*(.16+.96*line+field*.43);
        sky*=smoothstep(.235,.253,rad);
        sky+=vec3(1.,.67,.27)*2.12*exp(-abs(rad-.248)*121.);
        sky+=core*pow(abs(cos(a*13.+tm)),26.)*exp(-abs(rad-.29)*7.)*.25;
      }
      for(int i=0;i<${s>=2?1:3};i++){
        float k=float(i);
        vec2 layer=(uv-drift*(.18-.063*k))*vec2(18.,13.)+vec2(.5,.2)*tm*(.23+.46*k);
        sky+=rStar(layer)*(.4+.3*k)*core;
      }
      return sky;
    }
  `}function yo(s,t){let{kind:e,id:a,seed:o=1,density:l=1,turbulence:f=1,colors:p,mod:c=!1}=t,{sin:d,cos:n,PI:h,exp:w,sqrt:G,min:M,max:v,floor:T,pow:m}=Math,A=h*2,S=t.style==="natural",k=t.lod||0,u=k<2&&t.quality!=="eco",x=(...P)=>P.includes(a),b=P=>M(1,v(0,P)),F=P=>b(P)**2*(3-2*b(P)),z=(P=o)=>()=>(P=Math.imul(P,1664525)+1013904223>>>0)/4294967296,O=z(o^82455319),ie=[],ae=P=>({value:P}),N={low:ae(new Ne.Color(p[0])),tint:ae(new Ne.Color(p[1])),high:ae(new Ne.Color(p[2])),clockS:ae(0),castS:ae(0),breeze:ae(new Ne.Vector2),powerS:ae(1),disorder:ae(f),fieldS:ae(null),salt:ae(O()*58),softS:ae(+S)};function W(){if(N.fieldS.value)return;let P=new Uint8Array(256*256);for(let $=0;$<P.length;$++)P[$]=O()*256;let V=new Ne.DataTexture(P,256,256,Ne.RedFormat);V.minFilter=V.magFilter=Ne.LinearFilter,V.wrapS=V.wrapT=Ne.RepeatWrapping,V.needsUpdate=!0,N.fieldS.value=V}let U=`
    uniform vec3 low,tint,high;
    uniform vec2 breeze;
    uniform float clockS,castS,powerS,disorder,salt,softS;
    const float tau=6.28318530718;
    float sat(float x){return clamp(x,0.,1.);}
    mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    varying vec2 q;
    varying vec3 dataS;
  `,E=`
    uniform sampler2D fieldS;
    float sample2(vec2 p){
      vec2 f=fract(p);
      return texture2D(fieldS,(floor(p)+.5+f*f*(3.-2.*f))/256.).r;
    }
    float sample3(vec3 p){
      float z=fract(p.z);
      vec2 q=p.xy+floor(p.z)*vec2(37.,113.);
      return mix(sample2(q),sample2(q+vec2(37.,113.)),z*z*(3.-2.*z));
    }
    float fb(vec2 p){
      mat2 m=mat2(1.69,1.25,-1.25,1.69);
      float v=.52*sample2(p);
      p=m*p+.73;v+=.26*sample2(p);
      ${u?`p=m*p+.47;v+=.13*sample2(p);
      p=m*p+.79;v+=.065*sample2(p);
      return v+.012;`:"return v*1.14+.052;"}
    }
    float clouds(vec3 x){
      const mat3 m=mat3(.00,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
      float s=.51*sample3(x);x=m*x*2.08;
      s+=.265*sample3(x);x=m*x*2.11;
      ${u?"s+=.143*sample3(x);x=m*x*2.05;return s+.082*sample3(x);":"return s*1.18+.043;"}
    }
    float ridge(float x,float k){return exp(-abs(x)*k);}
  `,oe=`
    void main(){
      q=position.xy;dataS=vec3(0.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,X=`
    void main(){
      q=position.xy;dataS=vec3(0.);
      vec4 mv=modelViewMatrix[3];
      mv.xy+=vec2(length(modelViewMatrix[0].xyz),length(modelViewMatrix[1].xyz))*position.xy;
      gl_Position=projectionMatrix*mv;
    }`;function R(P,V,$,q,{order:L=4,add:le=!0,noisy:ee=!1,params:ne={},attributes:ue="",functions:fe=""}={}){ee&&W();let y=new Ne.ShaderMaterial({uniforms:{...N,...ne},transparent:!0,side:Ne.DoubleSide,depthWrite:!1,forceSinglePass:!0,blending:le?Ne.AdditiveBlending:Ne.NormalBlending,vertexShader:U+ue+$,fragmentShader:U+(ee?E:"")+fe+`
        void main(){
          float t=clockS;
          vec3 col=tint;
          float alpha=1.;
          ${q}
          if(alpha<.001)discard;
          gl_FragColor=vec4(max(vec3(.0),col),sat(alpha));
          #include <colorspace_fragment>
        }`}),I=new Ne.Mesh(V,y);return I.frustumCulled=!1,I.renderOrder=L,P.add(I),I}function Z(P=s){let V=new Ne.Group;return P.add(V),V}function D(P,V,$,q,L=1,le=.25,ee=s){let ne=R(ee,new Ne.PlaneGeometry(2,2),X,`
      float r=length(q);
      float width=exp(-r*r*14.);
      float point=exp(-r*22.);
      float slitAA=max(.006,.43*fwidth(q.y));
      float flareS=exp(-abs(q.y)/slitAA-abs(q.x)*4.)*min(1.,.009/slitAA);
      float halo=exp(-abs(r-.21)*57.)*(.44+.42*sin(t*4.3+r*16.));
      float corona=exp(-r*4.8);
      float v=corona*.45+point*.8+(flareS*slit+halo*.12)*(1.-softS);
      col=mix(tint,high,sat(point*3.+flareS*.4))*(.36+1.15*width+point*3.);
      alpha=v*powerS*strength*(1.-smoothstep(.76,1.,r))*(1.-.49*softS);
    `,{order:8,params:{strength:ae(L),slit:ae(le)},functions:"uniform float strength,slit;"});return ne.position.set(P,V,$),ne.scale.setScalar(q),ne}function _(P=2.6,V=.65){let $=R(s,new Ne.PlaneGeometry(2,2),oe,`
      float r=length(q),n=fb(q*9.+salt);
      float v=exp(-4.05*r)*(.63+.84*n)*(1.-smoothstep(.68,1.,r));
      col=mix(tint,high,exp(-r*7.))*(.53+v*1.9);
      alpha=v*powerS*strength;
      ${e==="bolt"&&!c?`
      float cycle=fract(clockS*3.85+${(o*.013).toFixed(6)});
      float d=r-.53*sqrt(cycle)+.046*(n-.5);
      float surge=ridge(d,101.)*(1.-cycle);
      float spokes=sin(atan(q.y,q.x+.0001)*15.+n*9.+cycle);
      float mark=exp(-abs(spokes)*19.)*ridge(d,4.1);
      alpha+=powerS*strength*(surge*.63+.32*mark);
      col+=high*(surge+.41*mark);`:""}
    `,{order:1,noisy:!0,params:{strength:ae(V)},functions:"uniform float strength;"});return $.rotation.x=-h/2,$.position.y=.018,$.scale.setScalar(P),$}function B(P,V,$,q){let L=v(32,Math.round($*l*(c?.44:1))),le=new Ne.InstancedBufferGeometry().copy(new Ne.PlaneGeometry(2,2)),ee=new Float32Array(4*L);for(let ue=0;ue<ee.length;ue++)ee[ue]=O();le.setAttribute("serial",new Ne.InstancedBufferAttribute(ee,4)),le.instanceCount=L;let ne={gate:`
        float a=b*tau+clockS*(.27+c*.23)+u*u*1.74;
        float r=radius*(.37+1.53*pow(1.-u,2.)+.07*sin(8.*u+12.*c));
        vec2 o=vec2(cos(a),sin(a));
        center=vec3(o*r,(c-.5)*1.25*(1.-u)-u*.3);
        tangent=vec3(vec2(-o.y,o.x)*r*u*1.47-.95*o,0.);
        center.x+=breeze.x*.034*(1.-u);
        speed=.095+.47*d+.67*u;
      `,corona:`
        float a=b*tau+clockS*(.35+c*.31)+u*1.37;
        float y=c*2.-1.,rw=sqrt(max(.0,1.-y*y));
        float r=radius*(1.12+.18*d+.96*u*u);
        vec3 o=vec3(cos(a)*rw,y,sin(a)*rw);
        center=o*r;
        tangent=vec3(-o.z,.06,o.x)*2.1+o*u;
        speed=.27+.59*d;
        center.xz+=breeze*.043*u;
      `,pillar:`
        float a=b*tau+clockS*.43+u*1.7;
        float r=radius*(.13+.97*pow(c,2.));
        center=vec3(cos(a)*r,u*6.7,sin(a)*r);
        center.xz+=breeze*.096*u;
        tangent=vec3(-.2*r*sin(a),1.75,.2*r*cos(a));
        speed=.12+1.27*d;
      `,hit:`
        float a=b*tau;
        float f=1.-exp(-3.3*u);
        float r=radius*(.05+c*.96)*f;
        center=vec3(cos(a)*r,.01+4.*u*(1.-u)*(.09+1.3*d*d),sin(a)*r);
        center.xz+=breeze*.022*u;
        tangent=vec3(cos(a)*(.32+c),(.5-u)*3.,sin(a)*(.32+c));
        speed=.12+.81*c+2.6*(1.-f);
      `}[V];R(P,le,`
      attribute vec4 serial;
      uniform float radius;
      void main(){
        float b=serial.x,c=serial.y,d=serial.z;
        float u=fract(serial.w+clockS*(.21+.53*d)*${V==="hit"?"1.95":"1."});
        vec3 center,tangent;
        float speed;
        ${ne}
        vec4 mv=modelViewMatrix*vec4(center,1.);
        vec3 dir=mat3(modelViewMatrix)*tangent;
        vec2 x=normalize(dir.xy+vec2(.0001)),perp=vec2(-x.y,x.x);
        float s=max(.001,length(modelViewMatrix[0].xyz));
        float szR=fract(37.61*b+1.6*c+27.1*d);
        float size=(.0046+.0091*pow(szR,3.))*(1.-.19*softS);
        speed*=1.-.58*softS;
        mv.xy+=s*(position.x*x*size*(1.+speed*6.7)+position.y*perp*size);
        gl_Position=projectionMatrix*mv;
        q=position.xy;
        dataS=vec3(smoothstep(0.,.09,u)*(1.-smoothstep(.43,1.,u)),szR,d);
      }`,`
        vec2 st=q*vec2(1.,1.-.33*q.x);
        float core=exp(-dot(st,st)*8.6);
        float v=(.33*exp(-dot(q,q)*3.3)+.77*core)*(1.-smoothstep(.7,1.,length(q)));
        col=mix(tint,high,sat(.14+dataS.y+.37*v))*(.67+2.1*v);
        alpha=v*dataS.x*(.94+dataS.z)*powerS;
      `,{order:10,params:{radius:ae(q)}})}function i(P,V=s){let $=P==="filaments"||P==="rim"||c,q=P==="filaments",L=P==="rim",le=P==="skip",ee=L?6:q?5:P==="fork"?3:1,ne=L||q?k>1?16:32:k>1?64:128,ue=Math.floor(($?4:P==="fork"?8:18)*(.6+l*.51)*(S?.59:1)*(k>1?.49:1)),fe=k>1?1:$?2:S?3:4,y=ee*(ne+1+ue*(33+fe*13)+12)*(u?2:1),I=new Ne.BufferGeometry,H=new Float32Array(y*6),Q=new Float32Array(y*6),ce=new Float32Array(y*8),ge=y>32767?new Uint32Array(y*6):new Uint16Array(y*6),we=[["position",H,3],["axisL",Q,3],["strengthL",ce,4]];for(let[se,ye,K]of we)I.setAttribute(se,new Ne.BufferAttribute(ye,K).setUsage(Ne.DynamicDrawUsage));I.setIndex(new Ne.BufferAttribute(ge,1).setUsage(Ne.DynamicDrawUsage)),R(V,I,`
      attribute vec3 axisL;
      attribute vec4 strengthL;
      void main(){
        vec3 v=position;
        float z=salt+strengthL.w+clockS*11.;
        v.x+=disorder*.009*sin(z+v.y*6.1+v.x*3.2);
        v.z+=disorder*.014*cos(z+v.y*4.8);
        v.xz+=breeze*.022*max(v.y,0.);
        vec4 mv=modelViewMatrix*vec4(v,1.);
        vec2 tangent=normalize((mat3(modelViewMatrix)*axisL).xy+vec2(.0001));
        vec2 norm=vec2(-tangent.y,tangent.x);
        float spread=abs(strengthL.x);
        mv.xy+=norm*length(modelViewMatrix[0].xyz)*strengthL.x;
        gl_Position=projectionMatrix*mv;
        q=vec2(sign(strengthL.x),strengthL.y);
        dataS=vec3(spread,strengthL.z,strengthL.w);
      }`,`
        float aa=clamp(.065+.49*fwidth(q.x),.1,.61);
        float x=abs(q.x);
        float phaseT=q.y*67.-clockS*11.+dataS.z;
        float flicker=sin(phaseT)*.63+.37*cos(phaseT*2.37);
        float vein=abs(q.x-(.29+.082*flicker)*sin(q.y*13.+dataS.z));
        float peel=exp(-vein/(.027+.48*aa))*max(.0,flicker)*.47;
        float fil=exp(-x*16.);
        float glow=exp(-x*4.1);
        float head=exp(-x*x/(aa*aa));
        float v=(.30*glow+1.15*head+.26*fil+peel)*(1.-smoothstep(.78,1.,x));
        float kink=.87+.13*sin(q.y*13.+t*13.4+dataS.z);
        col=(tint*.9+high*.1)*(.68+glow*1.3)+mix(high,vec3(1.),.52)*(head*3.71+fil)+tint*peel*3.;
        alpha=v*dataS.y*kink*powerS*min(1.0,.62*sqrt(.18/aa)+.36);
      `,{order:8});let Me=-1,Te,qe,Pe,Ve=.48+.68*f,_e=()=>Pe()*2-1,We=(se,ye,K,pe)=>{let te=new Array(K+1);te[0]=se,te[K]=ye;for(let J=K/2;J>=1;J/=2){for(let re=J;re<K;re+=J*2){let he=te[re-J],de=te[re+J];te[re]=[(he[0]+de[0])*.5+_e()*pe,(he[1]+de[1])*.5+_e()*pe*.72,(he[2]+de[2])*.5+_e()*pe]}pe*=.593}return te},ze=(se,ye,K,pe,te)=>{let J=se;if(u&&se.length>12){J=[se[0]];for(let re=1;re<se.length;re++){let he=se[v(0,re-2)],de=se[re-1],me=se[re],ve=se[M(se.length-1,re+1)],xe=[];for(let be=0;be<3;be++)xe[be]=(9*(de[be]+me[be])-he[be]-ve[be])*.0625;J.push(xe,me)}}for(let re=0;re<J.length;re++){let he=J[re],de=J[v(0,re-1)],me=J[M(J.length-1,re+1)],ve=re/(J.length-1),xe=pe?1-ve*.92:1-.24*n(A*ve),be=J!==se&&re%2===1,Se=.011+(.77+.39*(be?.5:Pe()))*ye*G(xe)*(S?.72:1),Ae=K*xe*(.75+.47*(be?.5:Pe()));if(re>0){let je=qe*2-2;ge[Te++]=je,ge[Te++]=je+1,ge[Te++]=je+2,ge[Te++]=je+2,ge[Te++]=je+1,ge[Te++]=je+3}for(let je=0;je<2;je++){let Be=qe*2+je;for(let Ie=0;Ie<3;Ie++)H[Be*3+Ie]=he[Ie],Q[Be*3+Ie]=me[Ie]-de[Ie];ce[Be*4]=(je?1:-1)*Se,ce[Be*4+1]=ve,ce[Be*4+2]=Ae,ce[Be*4+3]=te}qe++}};function ke(se){Te=0,qe=0,Pe=z(Math.imul(se,7919)+Math.imul(o,6907)>>>0);for(let ye=0;ye<ee;ye++){Pe=z(Math.imul(se,7919)+Math.imul(o,6907)+Math.imul(ye,2857)>>>0);let K=[_e()*.57,8.35,.2],pe=[0,.03,0],te=.136,J=.59,re=A*(ye+Pe())/ee;if(q){let me=.86+.44*Pe(),ve=.83*_e();K=[n(re)*me,ve,d(re)*me],pe=[n(re+.32)*2.16,ve+_e()*.9,d(re+.32)*2.16],J=.18,te=.057}else if(L){let me=re+.39+.64*Pe();K=[n(re),d(re),.04],pe=[n(me),d(me),.04],J=.079,te=.027}else le?(K=[-3.68,2.1,0],pe=[3.68,2.1,0],J=.64,te=.102):P==="fork"?(K=[d(re)*4.4,6.6,n(re)*4.4],pe=x(510)?[n(re)*1.6,.01,d(re)*1.6]:[0,.03,0],te=.087):P==="body"?(K=[.04,3.8,0],pe=[0,.12,0],te=.067,J=.43):a===526&&(J=.27);$&&!L&&!q&&(te*=.56);let he=We(K,pe,ne,J*Ve),de=Pe()*A;ze(he,te,$?.72:1.04,q,de);for(let me=0;me<ue;me++){let ve=1+T(Pe()*(ne-1)),xe=he[ve],be=(.46+.88*Pe())*(L?.19:q?.42:1.68),Se=A*Pe(),Ae=[xe[0]+be*n(Se),xe[1]+be*(le?_e():-.28-.94*Pe()),xe[2]+be*d(Se)];!L&&!q&&(Ae[1]=v(.013,Ae[1]));let je=We(xe,Ae,32,.182*be*Ve);ze(je,te*(.31+.32*Pe()),.37+.53*Pe(),!0,de);for(let Be=0;Be<fe;Be++){let Ie=je[2+T(26*Pe())],Ce=[Ie[0]+be*.42*_e(),Ie[1]-be*.49*Pe(),Ie[2]+be*.28*_e()];!L&&!q&&(Ce[1]=v(.013,Ce[1])),ze(We(Ie,Ce,8,.068*be*Ve),te*.27,.18+.44*Pe(),!0,de)}}}for(let ye of Object.values(I.attributes))ye.clearUpdateRanges(),ye.addUpdateRange(0,qe*2*ye.itemSize),ye.needsUpdate=!0;I.index.clearUpdateRanges(),I.index.addUpdateRange(0,Te),I.index.needsUpdate=!0,I.setDrawRange(0,Te)}ie.push(se=>{let ye=T(se*(L?7.1:q?5.8:3.85)+o*.013);Me!==ye&&(ke(ye),Me=ye)})}function r(){let P=x(502,503,517,504,550,764,73),V=x(505,543,688,965,528,524,808,530,532,359,538),$=V?Z():s;V&&($.position.y=2.26),i(V?"filaments":P?"skip":x(958,510,700)?"fork":c||x(283,329,907)?"body":"stroke",$),!P&&!V?(_(3.75,c?.52:1.32),D(0,.15,0,3.25,c?.5:1.93,.74),c||B(s,"hit",320,2.85)):P&&(D(-3.61,2.1,0,2.12,1,.55),D(3.61,2.1,0,2.13,1.14,.55)),ie.push(q=>{let L=((q*3.85+o*.013)%1+1)%1,le=.48+.35*w(-L*5)+.35*w(-Math.abs(L-.37)*23)+.12*n(q*5.7);N.powerS.value=(c?.72:1.04)*le})}function C(){let P=x(800,857,858),V=x(685,763,864,892),$=x(763,793,800,864),q=Z(),L=V?.355:P?2.36:1.72,le=P?2.36:2.28;if(q.position.y=P?.09:2.28,q.rotation.x=P?-h*.5:-.04,a===685&&(q.rotation.z=-.42),R(q,new Ne.PlaneGeometry(3.52,3.52),`
      void main(){
        q=position.xy;
        mat3 m=mat3(modelViewMatrix);
        vec3 eye=normalize(-modelViewMatrix[3].xyz);
        dataS=vec3(dot(eye,normalize(m[0])),dot(eye,normalize(m[1])),dot(eye,normalize(m[2])));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,`
      float r=length(q);
      if(r>1.75)discard;
      vec2 p=q;
      float instability=.5+.5*disorder;
      p.x+=fracture*.2*(fb(vec2(q.y*4.,t*.74))-.5);
      p-=dataS.xy*(.27*max(.0,1.-r));
      p.x-=breeze.x*.006*q.y;
      float d=length(p);

      vec2 offset=vec2(salt,-t*.54);
      vec2 root=turn(1.7*d-.42*t)*p;
      if(softS>.5){
        root=turn(.39*d-.13*t)*p;
        root-=breeze*.009*d;
        d+=.36*(fb(root*2.9+offset*.38)-.5);
      }
      float broad=fb(root*2.7+offset*.57);
      vec2 shear=turn(3.4*d-.49*t-.96*broad)*p;
      float rag=fb(shear*7.9+offset);
      float spall=fb(shear*27.+broad*5.+offset);
      float ring=d-1.+(.135*(broad-.5)+.095*(rag-.5)+.038*(spall-.5))*instability;
      vec3 hot=mix(tint,high,.4);
      float px=clamp(.54*fwidth(ring),.009,.071);
      float edge=exp(-abs(ring)/max(.0156,px))*min(1.,.018/px);
      float shine=ridge(ring,9.);
      float s=rag*.67+spall*.33;
      float lace=ridge(ring+.04*(rag-.5)+.022*(spall-.5),163.);
      float thread=ridge(ring-.22*(rag-.51)+.058*(spall-.5),104.);
      float filament=lace+.59*thread+.38*ridge(ring+.18*(broad-.44)-.32*(rag-.5),142.);
      float pulses=(.45+.94*smoothstep(.22,.74,spall))*(1.-.68*softS);
      float burning=(.15+1.85*pow(rag,3.))*shine;
      float glow=(.29+1.46*smoothstep(.29,.83,s))*ridge(ring,4.7);
      vec3 edgeLight=(tint*2.3+low*.39)*burning+tint*.36*glow;
      edgeLight+=hot*edge*pulses*1.35+high*filament*3.62*pulses;
      ${u?`
      // Refracted inner seam. Angular transport moves the caustic separately
      // from the slower sheath and the distant image inside the aperture.
      float caustic=fb(turn(t*.51-d*1.42)*p*vec2(24.,18.)+spall*1.67);
      float crest=ring+.068+.063*(caustic-.5);
      float causticRim=exp(-abs(crest)/px)*sat(.95-2.*abs(rag-.47));
      edgeLight+=high*causticRim*(.57+spall*.64)+tint*ridge(crest,21.)*.41;
      `:""}
      vec3 vapor=(low*.63+tint*.47)*pow(sat(1.42*(s-.17)),2.)*ridge(ring,2.1);
      vec3 interior=low*.011;
      if(ring<.09&&realmCode>.5){
        vec2 view=dataS.xy/max(.33,abs(dataS.z));
        vec2 uv=q*vec2(.89,1.12)+.018*(rag-.5);
        interior=otherWorld(uv,view,t,low,tint,high);
      }else if(ring<.09){
        float dist=log(d+.065);
        vec2 warp=turn(2.42*dist-.6*t+1.12*rag)*p/(.39+d*.73);
        float fine=fb(warp*10.4+offset*.74+spall*.25);
        float fold=fb(warp*5.7+fine*.91+turn(1.18*t)*vec2(.6,.0));
        float ridges=pow(1.-abs(2.*fold-1.),8.);
        float layer=pow(.5+.5*cos(dist*24.-t*3.+rag*10.+fine*7.),2.);
        float flux=.08+.67*pow(fold,2.)+.21*layer+.16*ridges;
        float mist=fb(warp*26.-t*.31);
        float stars=smoothstep(.78,.97,sample2(warp*173.));
        interior+=(low*.6+tint*.32)*flux*flux;
        interior+=(tint*.34+high*.085)*flux*mist*layer*layer;
        interior+=high*stars*pow(mist,4.);
        interior*=smoothstep(.0,.56,d);
        interior*=1.-voidGate*.92;
        interior+=mirrorGate*mix(tint,high,fold)*(.13+.3*p.y+.4*flux);
      }
      float thickness=sat((s-.33)*3.1+1.64*glow);
      float edgeFall=smoothstep(.12,.67,ring);
      col=interior+powerS*(edgeLight+vapor*thickness+high*.073*ridge(ring+.2,6.)*s*s);
      alpha=max(1.-smoothstep(-.02,.08,ring),sat(thickness*ridge(max(.0,ring),3.7)+filament+glow))*(1.-edgeFall);
      if(softS>.5){
        float layer=fb(root*5.7+rag*1.14-vec2(.073*t,t*.41));
        float mist=pow(sat(.12+layer+spall*.33),2.);
        vec3 vaporColor=mix(low*.27,tint*1.42,mist);
        col=col*.51+vaporColor*mist*ridge(ring,3.27);
        alpha=max(.71*alpha,1.-smoothstep(-.62,.54,ring-.21*mist));
      }
    `,{order:4,noisy:!0,add:!1,params:{realmCode:ae(t.realm??($?3:2)),realmDepth:ae(t.depth??1),fracture:ae(+V),voidGate:ae(+$),mirrorGate:ae(+(a===891))},functions:"uniform float fracture,voidGate,mirrorGate;"+is(k)}),!P&&!S&&!x(891,793)&&i("rim",q),B(q,"gate",V?360:800,1),!P){if(!S&&k<2)for(let ee of[.12,2.62,4.83,5.67])D(n(ee),d(ee),.038,.78,.74,.28,q);D(0,.14,.08,2.32,1.51,.64)}_(3.5,.79),ie.push((ee,ne,ue)=>{let fe=(ee*.284+.19)%1,y=x(860,865,867)?.02+.98*F(4.4*fe)*(1-F((fe-.76)*4.15)):1+.014*d(ee*2.37);q.scale.set((t.aperture??1)*L*y,le*(V?.49+.51*y:y),M(L,le)),q.rotation.y=P?0:.095*d(ee*.71),q.rotation.z=(a===685?-.42:0)+ne*.006,N.powerS.value=(a===866?.82+.29*d(ee*13.4):1)*(.92+.104*d(ee*3.73))})}function g(){let P=x(765,795,965),V=x(605,649),$=x(557,489),q=x(505,515,688,543),L=x(698,941,990,515),le=P?1.26:V?1.6:$?1.39:x(724,243)?.55:1.12,ee=Z();ee.position.y=$?le:2.43;let ne=P&&a===965?2.82:1.77;if(R(ee,new Ne.PlaneGeometry(ne*2,ne*2),`
      void main(){
        q=position.xy;
        vec4 mv=modelViewMatrix[3];
        mv.xy+=vec2(length(modelViewMatrix[0].xyz),length(modelViewMatrix[1].xyz))*position.xy;
        dataS=normalize(vec3(modelViewMatrix[0].z,modelViewMatrix[1].z,modelViewMatrix[2].z));
        gl_Position=projectionMatrix*mv;
      }`,`
      float r=length(q);
      if(r>limit)discard;
      vec2 p=q;

      if(heartS>0.)p.y-=.53*sqrt(abs(p.x));
      vec2 uv=turn(t*.43)*p*vec2(1.,1.-.33*heartS);
      float z=sqrt(max(0.,1.-min(r*r,1.)));
      vec3 n=vec3(uv,z);
      vec3 angle=vec3(dataS.xy*.52,0.);
      vec3 f=n*2.17+angle+vec3(salt,t*.44,-t*.84);
      float a=clouds(f);
      float b=clouds(f*2.11+a*1.7+vec3(0.,-.63*t,.18*t));
      float warp=(a-.51)*.17+(b-.46)*.056;
      float d=length(p)-1.+warp*disorder;
      float inner=1.-smoothstep(-.042,.045,d);
      float shell=ridge(d,34.);
      float fringe=ridge(d,7.5);
      vec3 hot=mix(tint,high,.53);
      vec3 fieldColor=low*.13;
      float rim=pow(1.-z,2.);
      float tendrils=.0;
      if(d<.4){
        vec2 swirl=turn(2.*z+2.6*b+.46*t)*p;
        float wisps=fb(swirl*6.2+vec2(.0,t*.32));
        float c=fb(swirl*13.3+vec2(-1.6*t,a*3.5));
        float streak=abs(a*1.17+.28*b+.32*wisps-.85);
        float web=ridge(streak,47.)+ridge(c+.31*b-.65,52.)*.3;
        float corona=shell*(.52+.83*c)+.62*fringe*wisps;
        float stormy=sat(.49*a+.42*b+.29*wisps);
        ${u?`
        float shellNoise=sample3(f*7.37+vec3(wisps*2.2,b*2.36,t));
        float ridged=ridge(shellNoise*.27+.73*wisps-.49,42.);
        web+=.32*ridged;
        corona+=.48*ridged*fringe;
        `:""}
        tendrils=web*fringe;
        vec3 plasma=low*.5*stormy+tint*(stormy*stormy+.21*web*web);
        plasma+=high*.16*web*web*wisps+tint*.29*wisps*wisps;
        vec3 core=high*exp(-r*4.2)*(1.1+2.35*stormy);
        fieldColor=plasma+core;
        if(fluid>.5||stone>.5){
          vec3 normalS=normalize(vec3(p,z)+vec3(a,b,c)*.23-.13);
          vec3 spec=normalize(vec3(-.43,.57,.67));
          float lens=pow(max(0.,dot(normalS,spec)),73.);
          float horizon=smoothstep(-.12,.03,normalS.y+b*.21-.1);
          float lines=ridge(b+.19*c-.62,43.);
          fieldColor=mix(low*.27,tint*.37,horizon)*(.17+.86*stormy);
          fieldColor+=high*(1.68*lens+.45*rim+.31*lines*lines);
          if(stone>.5){
            float rough=fb(p*58.+vec2(a,b)*3.);
            float facing=sat(dot(normalS,spec));
            fieldColor=mix(low,tint,sat(rough*1.3-.18))*(.13+facing*.88)*(.54+b-.53*lines);
          }
        }
        if(dark>.5)fieldColor=low*.03;
        if(eye>.5){
          float rad=length(p*vec2(2.8,.87));
          float iris=fb(vec2(atan(p.y,p.x+.0001)*29.,r*3.+t*.67));
          fieldColor=mix(vec3(.002),tint*iris+high*pow(iris,5.),smoothstep(.53,.59,rad));
        }
        float roughness=1.-.91*stone-.54*fluid;
        fieldColor*=inner;
        fieldColor+=hot*1.36*corona*roughness+high*1.47*web*fringe*roughness;
        fieldColor+=mix(tint,high,.32)*1.46*ridge(d-.1*(c-.57),88.)*roughness;
      }
      if(softS>.5&&dark<.5&&eye<.5){
        vec3 normalS=normalize(vec3(p,z)+vec3(a,b,a)*.22-.14);
        float diffuse=sat(dot(normalS,normalize(vec3(-.57,.79,.32))));
        float grain=fb(14.*uv+2.6*b+.38*t);
        vec3 body=mix(low,tint,sat(.14+grain*diffuse*1.23));
        fieldColor=mix(fieldColor,body*inner*(.29+1.6*grain),.51);
        fieldColor+=hot*pow(diffuse,42.)*.52;
      }
      col=fieldColor*powerS;
      alpha=max(inner*(1.-.39*fluid),sat(shell+fringe+tendrils));
      if(blackHole>.5){
        vec2 v=turn(-.21)*p;
        v.y+=.21*exp(-3.*abs(v.x))+.035*b;
        v.y+=.27*exp(-2.*abs(r-1.));
        float u=length(v*vec2(.62,2.83));
        float flow=fb(vec2(u*15.-t*1.3,atan(v.y,v.x+.0001)*1.75+t*.57));
        float disk=pow(flow+.13,3.)*ridge(.98-u,2.25)*smoothstep(.42,.9,r);
        disk+=ridge(v.y-.03*flow,36.)*(.34+.42*flow);
        vec3 diskC=mix(tint,high,sat(disk*.95));
        col+=diskC*disk*3.1+high*.61*pow(disk,3.);
        alpha=max(alpha,sat(disk*2.));
      }
      alpha*=1.-smoothstep(limit-.26,limit,r);
    `,{add:!1,noisy:!0,params:{dark:ae(+P),fluid:ae(+V),stone:ae(+$),heartS:ae(+(a===623)),eye:ae(+(a===682)),blackHole:ae(+(a===965)),limit:ae(ne)},functions:"uniform float dark,fluid,stone,heartS,eye,blackHole,limit;"}),$||(B(ee,"corona",q?456:335,1),!V&&!P&&!S&&D(0,0,0,2.74,.65,.59,ee),q&&!x(505,688,543)&&i("filaments",ee)),L){let ue=Z();for(let fe=0;fe<5;fe++){let y=D(0,0,0,1.42,1.5,.29,ue);ie.push(I=>{let H=I*1.36+A*fe/5,Q=a===990?(I*.43+fe/5)%1:1;y.position.set(2*n(H)*Q,ee.position.y+d(H*2.5+.43*I)*.92,d(H)*2*Q)})}}_(2.7,.62),ie.push((ue,fe,y)=>{let I=ue*.41%1,H=a===795?.16+.84*(1-F(I*1.18)):a===489?.51+.46*I:a===623?.95+.14*m(v(0,d(ue*6)),4):1+.026*d(2.7*ue);ee.scale.setScalar(le*H),ee.position.y=$?le*H:2.32+.14*d(ue*1.1),ee.position.x=$?(I-.5)*5.3:fe*.029,ee.position.z=y*.028,N.powerS.value=x(243)?.66+.27*d(ue*8.6):.96+.054*d(ue*3.46)})}function Y(){let P=e==="laser",V=!P&&x(77,78,92,716,748,981,106),$=x(984,985,986,695,835),q=a===657,L=x(954,716)?5:V?4:q?3:a===504?2:1,le=V?1.39:c?.98:P?$?.4:x(654,719,406)?1.34:.84:$?.59:L>1?.91:1.52;for(let ee=0;ee<L;ee++){let ne=ee-.5*(L-1),ue=new Ne.Vector3,fe=new Ne.Vector3,y=new Ne.Vector3;P?(fe.set(-3.48,2.1,0),y.set(3.48,2.12+ne*1.52,.04),a===504&&(fe.y+=ne*.74),a===729&&(y.y+=1.84),a===632&&(y.y=.21)):(fe.set(1.33*ne,.01,L===1?0:1.14*d(ee*.94)),y.copy(fe),y.y=V?10:8,V&&(y.x-=2.38));let I=Z(),H=fe.clone();ue.copy(y).sub(fe);let Q=q?[new Ne.Color("#ff3d38"),new Ne.Color("#45f897"),new Ne.Color("#9787ff")][ee]:N.tint.value;R(I,new Ne.PlaneGeometry(2,2,1,u?36:14),`
        uniform vec3 startS,beamS;
        uniform float radius,bandS,runS;
        void main(){
          float f=uv.y;
          vec3 center=startS+beamS*f;
          center.xz+=breeze*.009*sin(f*tau*.5)*disorder;
          center.y+=runS*sin(f*3.14159)*.084*sin(clockS*2.7+bandS);
          vec3 direction=mat3(modelViewMatrix)*beamS;
          vec2 n=normalize(vec2(-direction.y,direction.x)+vec2(.0001));
          vec4 mv=modelViewMatrix*vec4(center,1.);
          mv.xy+=n*position.x*radius*length(modelViewMatrix[0].xyz);
          gl_Position=projectionMatrix*mv;
          q=vec2(position.x,f);
          dataS=vec3(bandS,runS,1.);
        }`,`
          float u=q.x,h=q.y;
          float y=h*6.96;
          float tm=t*(1.4+dataS.x*.016);
          vec2 trail=vec2(u*4.6,y*.71-2.18*tm);
          float broad=fb(trail+salt+dataS.x);
          float dist=fb(2.2*trail+vec2(tm,broad*1.65));
          float fine=fb(vec2(u*42.,y*4.-tm*16.)+2.6*broad+dataS.x);
          float diff=fb(vec2(u*14.+dist*1.4,y*1.61-tm*5.2));
          float flux=.21+.54*broad+.28*fine;
          float deviation=(broad-.5)*.24*disorder;
          float x=u+deviation+.018*(fine-.5)*disorder;
          float p=tm*3.57-y*3.+dataS.x+diff*.96;
          float a=sin(p)*.17,b=sin(p*1.46+.47)*.33;
          float aa=clamp(.51*fwidth(x),.008,.12);
          float strand=ridge(x-a,53.)+ridge(x-b+.11*dist,83.)*.75+ridge(x+.47*sin(p*.85+dist),103.)*.29;
          float flareS=ridge(x,4.4)*flux;
          float hotFilament=exp(-abs(x)/max(.023,aa))*min(1.,.031/aa);
          ${u?`
          float weft=sample2(vec2(u*71.+diff*1.43,y*9.3-12.1*tm));
          float fringe=abs(abs(x)-.27-.13*(weft-.5)-.067*dist);
          strand+=exp(-fringe/(.012+aa))*(.21+.53*weft);
          `:""}
          float edge=pow(diff+.19,5.)*ridge(x,1.88);
          float m=pow(sat(1.27*fine),6.);
          float light=ridge(x,11.52)*(.61+1.26*m);
          float bed=ridge(x,4.06)*pow(broad+.28,3.);
          float shell=bed+light+strand*.5+edge;
          col=hueS*(light*1.63+edge*1.37+strand*1.53+flareS*.98);
          col+=high*(2.88*hotFilament+strand*1.19+pow(m,2.)*bed);
          col+=low*shell*.73;
          alpha=sat((.38*bed+light+strand+edge+flareS)*powerS);
          if(softS>.5){
            float vol=pow(sat(broad+.29),2.)*ridge(x,3.21);
            float penumbra=ridge(x,6.)*sat(.28+diff);
            col=hueS*(.48+vol*1.46)+high*(.21*vol+.83*penumbra+hotFilament);
            alpha=sat(.77*vol+penumbra*.64+hotFilament*.47);
          }
          if(shade>.5){
            col=mix(col,low*.08,ridge(x,9.));
            alpha=max(alpha,ridge(x,13.));
          }
          if(ambientS>.5){
            float variation=fb(vec2((u+.031*sin(.37*t))*13.+dataS.x,h*.4+.19*t));
            float shaft=sat(.3+variation+.8*(fine-.62))*pow(sat(1.-abs(u)),1.44);
            col=hueS*mix(.78,1.4,broad)+high*variation*.66;
            alpha=shaft*.31*powerS*smoothstep(-.05,.46,h);
          }
          float ends=dataS.y>.5?smoothstep(0.,.04,h)*(1.-smoothstep(.96,1.,h)):1.-smoothstep(.76,1.,h);
          alpha*=ends*strength*(1.-smoothstep(.66,1.,abs(u)));
        `,{order:6,noisy:!0,add:a!==764,params:{hueS:ae(Q),startS:ae(H),beamS:ae(ue),radius:ae(le),bandS:ae(ee*3.8),runS:ae(+P),ambientS:ae(+V),shade:ae(+(a===764)),strength:ae(c?.25:L>=2?.81:1)},functions:"uniform vec3 hueS; uniform float ambientS,strength,shade;"}),!V&&!c&&(D(...fe.toArray(),P?1.94:2.41,1.26,.4),P&&D(...y.toArray(),2.26,1.72,.54))}!P&&!c&&(_(3.5,V?.45:1.12),B(s,"pillar",V?360:830,V?3.5:$?.67:1.61),!V&&!$&&B(s,"hit",230,1.9)),ie.push(ee=>{N.powerS.value=(.93+.064*d(7*ee)+.076*d(3.6*ee))*(x(409,701,870,711,982,869)?.46+.74*m(.5+.5*d(ee*3.1),2):1)})}if(e==="bolt")r();else if(e==="portal")C();else if(e==="orb"&&a===543&&!c){let P=Do(s,t,2);ie.push(V=>P.moons(N.castS.value,V,.48))}else e==="orb"?g():Y();let j=x(608,729)?.31:x(515,543)?.48:a===685?.32:a===409?.25:null;if(!c&&!t.loop&&j!==null){let P=R(s,new Ne.PlaneGeometry(2,2),X,`
      float age=(castS-contactTime)*4.8;
      if(age<0.||age>=1.)discard;
      float r=length(q),a=atan(q.y,q.x+.0001);
      float n=fb(q*6.+t*.81);
      float d=r-.81*sqrt(age)+.08*(n-.51);
      float ring=ridge(d,49.)+.41*ridge(d+.073,78.);
      float rays=pow(.5+.5*cos(a*31.+n*12.7),13.)*ridge(d,6.);
      float core=exp(-r*4.6)*(1.-age)*2.1;
      float flare=exp(-abs(q.y)*58.-abs(q.x)*3.7);
      col=high*(1.75*core+.96*flare+.63*ring)+tint*(.94+.56*rays);
      alpha=(core+.61*ring+.59*rays+.44*flare)*(1.-age)*(1.-smoothstep(.79,1.,r));
    `,{order:9,noisy:!0,params:{contactTime:ae(j)},functions:"uniform float contactTime;"});P.position.set(e==="laser"?3.48:0,a===729?3.96:e==="laser"?2.12:a===409?.22:2.33,.24),P.scale.setScalar(e==="laser"?1.61:2.46),ie.push(()=>{let V=N.castS.value-j;P.visible=V>=0&&V<.21})}return(P,V=0,$=0)=>{N.castS.value=P/(t.duration||1),S&&(P*=.81),N.clockS.value=P,N.breeze.value.set(V,$);for(let q=0;q<ie.length;q++)ie[q](P,V,$)}}import*as kt from"three";function w1(){let s=new Uint8Array(131072),t=347;for(let a=0;a<s.length;a+=2)t=Math.imul(t,1664525)+1013904223|0,s[a]=t>>>24;for(let a=0;a<256;a++)for(let o=0;o<256;o++)s[2*(o+256*a)+1]=s[2*((o+37&255)+256*(a+17&255))];let e=new kt.DataTexture(s,256,256,kt.RGFormat);return e.magFilter=e.minFilter=kt.LinearFilter,e.wrapS=e.wrapT=kt.RepeatWrapping,e.needsUpdate=!0,e}function no(s,t){let{kind:e,id:a,seed:o=a,colors:l,density:f=1,turbulence:p=1,mod:c=!1,sourceKind:d=e}=t,n=(...X)=>X.includes(a),h=d==="burst",w=e==="smoke",G=e==="mist",M=e==="dust",v=h&&a===418,T=t.quality==="eco"?Math.max(2,t.lod|0):Math.max(0,t.lod|0),m=n(233,405,420),A=n(205),S=n(201),k=n(139,202),u=n(67,116,581),x=n(1,2,3,7,12,17,27,34,36,47,50),b=n(217,319,343,397,567,571),F=l.map(X=>new kt.Color(X)),O=F[1].r>F[1].b*1.7&&F[1].r>.62&&!b&&!M,ie={detail:{value:T},seconds:{value:0},air:{value:new kt.Vector2},turbulence:{value:p},shade:{value:F[0]},tint:{value:F[1]},bright:{value:F[2]},extra:{value:c?1:0},period:{value:n(375,376,377)?1.7:a===418?1.48:2.86},ember:{value:O?1:0},ident:{value:a},origin:{value:o%32749*.0123}},ae=(o^Math.imul(a,2246822519))>>>0,N=()=>(ae=Math.imul(1664525,ae)+1013904223>>>0)/4294967296,W=`
    uniform vec3 shade,tint,bright;
    uniform float detail,seconds,turbulence,extra,period,ember,ident,origin;
    uniform vec2 air;
    varying vec2 uv0;
    varying float localEvent;
    varying vec4 life,patchData;
    const float tau=6.28318530718;
    float sat(float x){return clamp(x,0.,1.);}
    vec2 polar(float a){return vec2(cos(a),sin(a));}
    mat2 rot(float a){vec2 z=polar(a);return mat2(z.x,z.y,-z.y,z.x);}
    float ageAt(float t){return fract(t/period)*period;}
    float pulse(float t){return .91+.053*sin(t*12.7)+.043*sin(25.3*t)+.03*sin(5.1*t);}
    vec3 temp(float heat){
      float a=sat(heat);
      vec3 cool=mix(shade*.28,tint*1.19,smoothstep(.02,.74,a));
      vec3 warm=mix(cool,bright*vec3(2.4,1.53,.76),smoothstep(.72,1.09,a));
      vec3 palette=mix(cool,bright*1.76,smoothstep(.64,1.09,a));
      return mix(palette,warm,ember)*(1.+2.65*max(0.,heat-.75));
    }
  `,U=`
    uniform sampler2D lattice;
    float n(vec3 p){
      vec3 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      vec2 c=texture2D(lattice,(i.xy+f.xy+i.z*vec2(37.,17.)+.5)/256.).rg;
      return mix(c.x,c.y,f.z);
    }
    const mat3 twist=mat3(.00,.8,.60,-.8,.36,-.48,-.60,-.48,.64);
    float field(vec3 p){
      float f=n(p)*.485;
      p=twist*p*2.08+13.81;
      f+=n(p)*.257;
      if(detail>=3.)return .5+(f-.371)*1.12;
      p=twist*p*2.06+7.13;
      f+=n(p)*.138;
      if(detail>=2.)return .5+(f-.44)*1.06;
      p=twist*p*2.04+31.7;
      f+=n(p)*.077;
      p=twist*p*2.03+12.6;
      return f+n(p)*.043;
    }
  `;function E(X,R,Z,D,{add:_=!1,textured:B=!0,segments:i=1}={}){B&&!ie.lattice&&(ie.lattice={value:w1()});let r=i===1?1:Math.max(9,Math.ceil(i*[1.69,1.25,.84,.56][Math.min(3,T)])),C=new kt.PlaneGeometry(2,2,1,r),g=new kt.InstancedBufferGeometry().copy(C);C.dispose();let Y=X>5&&T>=2?.68:1,j=v?3*Math.max(1,Math.round(X*Y*.48)):Math.max(1,Math.round(X*Y));g.instanceCount=j;let P=new Float32Array(j*4),V=new Float32Array(j*4);for(let L=0;L<j;L++)P.set([N(),N(),N(),N()],L*4),V.set([N(),N(),(L+.5)/j,L],L*4);g.setAttribute("jitter",new kt.InstancedBufferAttribute(P,4)),g.setAttribute("params",new kt.InstancedBufferAttribute(V,4));let $=new kt.ShaderMaterial({uniforms:ie,transparent:!0,side:kt.DoubleSide,depthWrite:!1,forceSinglePass:!0,blending:_?kt.AdditiveBlending:kt.NormalBlending,vertexShader:W+`
        attribute vec4 jitter,params;
        vec4 mv(vec3 p){return modelViewMatrix*vec4(p,1.);}
        float scaleOf(){return length(modelViewMatrix[0].xyz);}
        void main(){
          float t=seconds,evt=ageAt(t),a=jitter.x,b=jitter.y,c=jitter.z,d=jitter.w;
          float e=params.x,f=params.y,i=params.z,j=params.w;
          ${v?`
            float lane=mod(j,3.);
            float local=evt-period*lane*${cs};
            evt=max(0.,local);
          `:""}
          localEvent=evt;
          vec3 pos=vec3(0.);
          uv0=position.xy;life=vec4(0.);patchData=jitter;
          vec2 offset=vec2(0.);
          ${Z}
          ${v?`
            pos.x+=1.76*(lane-1.);
            if(local<0.)life.x=0.;
            else life.x*=smoothstep(.0,.026,local);
          `:""}
          if(life.x<.0009){gl_Position=vec4(3.,3.,3.,1.);return;}
          vec4 view=mv(pos);
          view.xy+=offset*scaleOf();
          gl_Position=projectionMatrix*view;
        }`,fragmentShader:W+(B?U:"")+`
        void main(){
          float t=seconds,evt=localEvent;
          vec2 q=uv0;
          float fade=life.x,age=life.y,s=life.z,h=life.w;
          float alpha=0.;
          vec3 col=vec3(0.);
          ${D}
          if(alpha<.001)discard;
          gl_FragColor=vec4(max(col,vec3(0.)),sat(alpha));
          #include <colorspace_fragment>
        }`}),q=new kt.Mesh(g,$);q.frustumCulled=!1,q.renderOrder=R,q.name="Thermal transport \xB7 "+e,s.add(q)}if(e==="flame"){let X=A||S,R=c?h?3.72:2.45:A?2.25:S?3.3:m?5.8:n(208)?2.4:n(222,204)?5.38:4.7,Z=c?h?1.38:.39:A?.03:S?.19:n(222,207,208)?1.48:m?.12:.87,D=c?h?1.17:.54:A?.32:S?.57:m?1.35:1.04,_=i=>Number(i).toFixed(3),B=m?`
      pos.x=-2.94+g*extent;
      pos.y=1.52+pos.y*.09+g*g*.91;
      pos.yz+=vec2(.21*sin(g*18.-t*9.),.23*cos(g*15.-t*7.))*g*turbulence;
      vec3 along=vec3(1.,.04+g*.26,.08);
      radius*=.23+1.39*g;
    `:`
      pos.y=.024+g*extent;
      vec3 along=vec3(air.x*.042*g,1.,air.y*.042*g);
    `;E((X?2.4:c?2.8:5.7)*Math.pow(f,.57)+1,7,`
      float g=uv.y;
      float time=t*(${A?".49":"1."});
      float angle=tau*fract(j*.381966+origin);
      float root=pow(i,.77);
      float lift=1.-root*.54;
      float extent=${_(R)}*lift*(.94+.08*b+.047*sin(time*4.+angle));
      float phase=angle+g*6.-time*6.7;
      pos.xz=polar(angle)*(${_(Z)}*root*(1.-.33*g));
      ${n(435)?"pos.x+=mod(j,2.)<.5?-.79:.79;":""}
      float radius=(.64+.44*c)*${_(D)}*(.78+.54*g);
      float stride=radius*g*(.33+.36*g)*turbulence;
      pos.xz+=stride*(.64*polar(phase)+.32*polar(time*3.6+angle+g*12.));
      pos.xz+=air*extent*g*g*(${A?".025":".056"});
      ${B}
      vec3 tangent=mat3(modelViewMatrix)*along;
      vec2 side=vec2(tangent.y,-tangent.x)/max(.18*scaleOf(),length(tangent.xy));
      offset=position.x*side*radius;
      if(length(side)<.95)offset.y+=position.x*radius*(1.-length(side));
      life=vec4(1.-.18*i,g,137.*d+a*17.,.12+.87*e);
    `,`
      float x=q.x,y=age;
      float tm=t*(.84+.32*h)*${A?".55":"1."};
      vec3 p=vec3(2.4*x,3.8*y-tm*3.45,s+tm*.92);
      float tease=.49+.47*turbulence;
      vec3 bend=vec3(n(p*.88),n(p*.94+8.1),n(p*.68+21.4))-.5;
      p+=bend*tease;
      float curls=field(p*1.4);
      float lace=n(p*5.7+bend*3.3);
      float fine=.5;
      if(detail<2.){
        float footprint=max(fwidth(p.x),fwidth(p.y));
        fine=mix(n(p*15.3+s),.5,smoothstep(.03,.13,footprint));
        // Secondary advection tears the outer sheet into translucent tendrils.
        vec3 micro=twist*p*4.38+vec3(lace*1.6,-tm*.81,bend.x*3.1);
        curls+=(n(micro)-.5)*.117;
        lace=mix(lace,n(micro*1.76+curls),.23);
      }
      float lean=x+(.32+.45*y)*(curls-.49)*tease+.11*bend.x;
      float root=1.-smoothstep(.0,.32,y);
      float pillar=abs(lean)*(.91+.42*y);
      float taper=.64+.11*sin(y*5.4)-.66*y-.09*root;
      float ridges=(curls-.49)*(.86+.18*y)+bend.x*.22+.052*(lace-.5);
      float body=taper-pillar+ridges*tease;
      float rim=1.-smoothstep(.018,.28,abs(body));
      float shreds=smoothstep(.47,.86,lace+fine*.12);
      float tongues=smoothstep(-.13,.22,body+.06*(fine-.5));
      float heat=.61+.34*body-.46*y+.28*(curls-.5)+.22*rim+.18*shreds-.13*root;
      heat+=.048*sin(3.1*tm+s)+.36*(1.-smoothstep(.0,.57,y))*(1.-abs(x));
      float airGap=.32+.68*smoothstep(.16,.62,curls+.08*(fine-.5)+.2*root);
      float veil=exp(-abs(body-.018)*9.4)*smoothstep(.34,.79,lace+.14*(fine-.5));
      float original=smoothstep(-.19,.15,body)*(.22+.58*airGap)+rim*shreds*.23+veil*.153;
      heat+=veil*(.12+.11*y)-.081*(1.-airGap);
      alpha=original*fade*(1.-smoothstep(.73,.995,abs(x)))*(1.-smoothstep(.66,1.,y));
      alpha*=smoothstep(.0,${h?".136":".057"},y+(.11*curls-.057)*smoothstep(.0,.027,y));
      ${h?"alpha*=1.-smoothstep(.58,2.1,evt);":""}
      col=temp(heat)*pulse(tm)*(.74+.39*tongues);
      col+=tint*veil*(.41+.34*shreds)+bright*.22*exp(-16.*abs(body+.012))*shreds;
      ${n(424,784)?"col=mix(shade*.18,col*1.65,rim*rim);alpha=sat(alpha*1.58);":""}
    `,{segments:24}),!c&&!m&&!X&&!n(435)&&E(1,3,`
        pos=vec3(position.x*1.96,.019,position.y*1.54);
      `,`
        float d=length(q);
        if(d>1.)discard;
        vec3 p=vec3(q*9.,origin);
        float emberBed=field(p);
        float fissure=pow(1.-abs(2.*n(p*4.9+emberBed)-1.),4.);
        float bed=(emberBed+.56*fissure)*(.82+.18*n(p*1.8+t*1.21));
        alpha=(1.-smoothstep(.34,.95,d+.43*(emberBed-.5)))*.92;
        col=temp(max(.0,bed-.15))*bed*.72+shade*.027;
      `)}function oe(X,R,Z,D){let _=X==="detonation",B=X==="mist",i=X==="dust";E(Math.max(4,R*Math.sqrt(f)),_?6:4,`
      float cycle=fract(i+t*.224);
      float angle=tau*(c+origin);
      float rad=.5,fall=1.;
      vec2 skew=vec2(1.);
      ${Z}
      float roll=(c-.5)*2.1*cycle*turbulence;
      float shapeNoise=.9+.26*e;
      offset=position.xy*rad*skew*shapeNoise;
      life=vec4(fall,cycle,173.*c+61.*b,roll);
      patchData=vec4(a,b,pos.y,rad*skew.y*shapeNoise);
    `,`
      if(fade<.003||dot(q,q)>1.)discard;
      float localY=patchData.z+q.y*patchData.w;
      vec2 uv=rot(h)*q;
      float phase=(.46+.33*patchData.x)*t;
      vec3 p=vec3(uv*2.74,s+phase*.57);
      p.y-=phase*.6;
      float wobble=.84+.64*turbulence;
      vec3 roll=vec3(n(p*.88),n(p*.94+15.2),n(p*.69+7.13))-.48;
      p+=roll*wobble;
      float f=field(p*1.52);
      float l=length(uv+roll.xy*.37);
      float edge=.65-l+.81*(f-.5)+.19*roll.z;
      float a=smoothstep(-.19,.47,edge)*(1.-smoothstep(.76,1.,length(q)));
      float volume=a*(.6+.77*f);
      float scatter=.0;
      if(detail<2.){
        // Two additional samples along the light vector estimate local optical
        // depth. Gradients below give the near side its smaller self-shadow.
        vec3 incident=vec3(-.25,.37,.11);
        vec3 sampleAt=p*1.52;
        float extinction=.64*n(sampleAt+incident)+.36*n(sampleAt+incident*2.7);
        float shell=1.-smoothstep(.036,.4,abs(edge));
        float wisp=n(sampleAt*3.92+roll*2.19);
        scatter=sat(.49+1.66*(f-extinction)+.53*(wisp-.5));
        volume*=.93+.26*shell*wisp+.1*scatter;
      }
      vec3 normal=normalize(vec3(q+roll.xy*.72,sqrt(max(.0,1.-dot(q,q)))));
      vec2 grad=clamp(vec2(dFdx(f),dFdy(f))*min(49.,.32/max(.001,fwidth(q.x))),-.75,.75);
      float light=sat(.49+dot(normal,vec3(-.44,.63,-.16))+dot(grad,vec2(.26,-.36))-.21*a);
      float rim=1.-abs(normal.z);
      float direct=.22+.53*light+.28*rim+.26*f;
      if(detail<2.)direct*=.68+.54*scatter+.12*rim;
      volume=1.-exp(-1.39*volume);
      
      alpha=volume*fade*${D.toFixed(3)}*(1.+.093*min(detail,3.));
      alpha*=smoothstep(-.03,.095,localY);
      ${_?`
        float core=.81-1.53*age+1.26*(f-.51)-.76*l+.38*roll.y;
        float fire=smoothstep(-.026,.22,core);
        vec3 soot=mix(tint*.16,vec3(.029,.024,.021),ember);
        vec3 cloud=soot*direct+vec3(.083,.065,.044)*light*(.28+rim+age);
        float heat=.34+.84*core+.21*light+.46*(f-.5);
        col=mix(cloud,temp(heat)*(.69+.44*direct),fire);
        col+=tint*(.31+.69*scatter)*exp(-abs(core-.04)*11.)*1.53;
        col+=tint*.12*pow(max(0.,1.-age),3.)*rim;
      `:B?`
        col=(tint*.67+bright*.15)*(.52+.61*direct);
        alpha*=.63+.58*f;
      `:i?`
        col=mix(shade,tint,.22+.38*light)*(.54+.55*direct);
        col+=bright*.081*pow(light,3.);
      `:`
        vec3 ash=mix(shade*.79+tint*.36,vec3(.025,.02,.018),ember);
        vec3 silver=mix(bright,vec3(.52,.56,.64),ember);
        col=ash*(.21+.54*direct)+silver*.23*(.08+light*light+rim*.64)*(.59+.51*f);
        col+=silver*.14*scatter*rim*(.7+light);
        float embers=ember*exp(-max(0.,localY)*.89);
        col+=tint*embers*(.19+light*.23+rim*.17)*pulse(t);
        ${h?"col+=tint*exp(-3.48*evt)*direct;":""}
      `}
    `)}if(w||G){let X=`
      rad=(.51+cycle*1.12)*(.86+.5*d);
      pos.y=.089+5.1*cycle;
      pos.xz=polar(angle)*(.095+.45*cycle)*e;
      pos.xz+=polar(2.4*t-7.6*cycle)*.23*turbulence*cycle;
      pos.xz+=air*cycle*cycle*.56;
      fall=smoothstep(.0,.048,cycle)*(1.-smoothstep(.51,1.,cycle));
    `;k&&(X=`
      rad=(.09+.54*cycle)*(.69+.5*d);
      pos.y=.25+cycle*4.29;
      pos.xz=polar(angle)*.1*f+air*cycle*cycle*.34;
      pos.xz+=polar(2.6*t-10.4*cycle)*.25*cycle*turbulence;
      fall=smoothstep(.0,.065,cycle)*(1.-smoothstep(.46,1.,cycle));
    `),c&&d==="flame"&&(X+=`
      pos.y=.91+pos.y*.91;
      pos.xz*=1.34;
      rad*=1.14;
      fall*=smoothstep(.07,.31,cycle);
    `),c&&d==="projectile"&&(X+=`
      pos*=.72; rad*=.58;fall*=.8;
    `),n(66,91,509)&&(X=`
      rad=1.84+c;
      pos=vec3((d-.5)*10.,3.41+e*1.12,(f-.5)*4.);
      pos.xz+=air*(cycle-.5)*.8;
      skew=vec2(1.37,.78);
      fall=sin(cycle*3.14159);
    `),G&&!n(123,140)&&(X=`
      cycle=fract(a+t*(.112+.034*e));
      pos=vec3((d-.5)*9.,.23+.46*e+.37*cycle,(f-.5)*6.8);
      pos.xz+=air*(cycle-.5)*1.44;
      rad=1.05+1.6*cycle;
      skew=vec2(1.68,.46);
      fall=smoothstep(.0,.19,cycle)*(1.-smoothstep(.69,1.,cycle));
    `),(n(125,126,232,460)||m)&&(X=`
      rad=(.14+1.11*cycle)*(.84+.52*d);
      pos=vec3(-2.56+cycle*5.2,1.68+cycle*.6,0.);
      pos.yz+=polar(angle)*cycle*.76*e;
      pos.xz+=air*cycle*cycle*.41;
      fall=smoothstep(.0,.09,cycle)*(1.-smoothstep(.43,1.,cycle));
    `),c&&d==="dust"&&(X=`
      rad=.31+cycle*.66;
      pos.xz=polar(angle)*cycle*1.64+air*cycle*.27;
      pos.y=.1+.72*cycle;
      fall=sin(cycle*3.14159);
    `),h&&(X=`
      cycle=evt/period;
      float expansion=1.-exp(-cycle*7.);
      rad=.43+expansion*(.71+.91*e);
      pos.xz=polar(angle)*(.41+.91*e)*expansion+air*cycle*cycle*.59;
      pos.y=.23+expansion*(.49+1.33*f)+cycle*2.36;
      fall=smoothstep(.0,.16,cycle)*(1.-smoothstep(.4,.99,cycle));
    `),oe(G?"mist":"smoke",c?13:G?19:k?32:22,X,c?.48:G?.34:k?.68:.84)}if((M||e==="burst")&&oe("dust",u?24:x?26:19,u?`
      pos=vec3((d-.5)*11.,.11+e*e*4.,(f-.5)*5.);
      pos.x+=4.*(cycle-.5);
      pos.xz+=air*(cycle-.5)*2.;
      rad=1.19+1.54*cycle;
      skew=vec2(1.36,.71);
      fall=sin(cycle*3.14159);
    `:`
      cycle=${h?"evt/period":"fract(t*.57)"};
      cycle=max(.0,cycle-.08*b);
      float expansion=1.-exp(-cycle*5.);
      float range=${h?"3.47":x?"1.63":"2.52"};
      rad=(.23+expansion*.92)*(.67+.65*f);
      pos.xz=polar(angle)*range*(.4+.73*d)*expansion;
      pos.xz+=air*cycle*cycle*.28;
      pos.y=.09+cycle*(.31+.8*e);
      ${x&&!h?`
        float eddy=sin(3.*angle+2.3*expansion);
        rad*=.58+.24*e;
        pos.y+=.32*expansion*(.6+eddy);
        pos.xz+=polar(angle)*expansion*(.63*eddy+.21*e);
        pos.x+=cycle*.67;
      `:""}
      ${n(214,215,250)?"pos.y=4.83-4.52*cycle;":""}
      skew=vec2(1.24,.66);
      fall=smoothstep(.0,.053,cycle)*(1.-smoothstep(.24,.91,cycle));
    `,h?.47:x?.61:.79),e==="burst"&&(E(1,8,`
      pos.y=.81;
      offset=position.xy*(3.25+evt*1.48);
      life.x=exp(-evt*7.9);
    `,`
      float d=length(q);
      float ray=exp(-abs(q.y)*71.-abs(q.x)*4.);
      float optics=exp(-d*6.37)+.19*ray;
      col=bright*5.4;
      alpha=fade*optics*(1.-smoothstep(.31,.94,d));
    `,{add:!0,textured:!1}),b||oe("detonation",17,`
      cycle=max(0.,evt-.051*a)/(period*(.62+.31*c));
      float k=1.-exp(-cycle*9.);
      pos.xz=polar(angle)*k*(.28+1.56*b)+air*.47*cycle*cycle;
      pos.y=.41+k*(.31+1.76*(1.-b)+.77*e)+cycle*1.67;
      rad=.29+(1.27+.54*b)*k;
      fall=1.-smoothstep(.28,.92,cycle);
    `,1.15)),e==="burst"&&T<3&&n(49,217,221,377,381,382,402,416,418,506,617,653,797,854,884,968)&&E(1,5,`
      float cycle=sat(evt/(period*.39));
      float radius=(1.-pow(1.-cycle,3.6))*${v?"2.64":"4.29"};
      pos=vec3(position.x*radius,.061,position.y*radius);
      pos.xz+=air*cycle*cycle*.083;
      life=vec4(smoothstep(.0,.054,cycle)*(1.-smoothstep(.16,.97,cycle)),cycle,origin,.0);
    `,`
      float d=length(q);
      if(d>1.)discard;
      vec3 p=vec3(q*4.71,s-age*2.17);
      float grains=field(p);
      float r=d-.74+.17*(grains-.5);
      float front=exp(-abs(r)*36.);
      float trail=exp(-abs(r+.13)*8.71)*smoothstep(.23,.71,grains);
      col=mix(shade*.75+tint*.36,temp(.47+.41*front),front*(1.-age));
      alpha=(.57*front+.46*trail)*fade*(1.-smoothstep(.84,1.,d));
    `),e==="burst"&&n(49,217,221,377,381,382,402,416,418,506,617,653,797,854,884,968)&&(E(21*Math.sqrt(f),7,`
      float cycle=sat((evt-a*.072)*(.94+.38*b));
      float u=uv.y,front=1.-exp(-cycle*6.7);
      float stretch=front*(.16+.84*u);
      float dist=stretch*(2.24+2.35*d);
      vec3 direction=normalize(vec3(cos(c*tau),.24+1.52*e,sin(c*tau)));
      pos=vec3(0.,.47,0.)+direction*dist;
      pos.y-=dist*dist*.058*cycle;
      pos.xz+=air*cycle*cycle*.17;
      pos.xz+=polar(tau*d+u*5.7+cycle)*stretch*.097*turbulence;
      vec2 sp=(mat3(modelViewMatrix)*direction).xy;
      vec2 side=vec2(-sp.y,sp.x)/max(.15,length(sp));
      offset=side*position.x*(.08+.18*f)*(.49+.52*sin(u*3.14159))*(1.14-.76*u+cycle*.38);
      life=vec4((1.-smoothstep(.24,.98,cycle))*smoothstep(.0,.07,cycle),cycle,71.*a+origin,u);
    `,`
      if(fade<.003)discard;
      vec3 p=vec3(q.x*1.17,h*12.7-age*5.3,s);
      float grit=field(p);
      float edge=.13+grit*.71-abs(q.x+.52*(grit-.5));
      float a=smoothstep(-.1,.37,edge)*smoothstep(.01,.29,h)*(1.-smoothstep(.89,1.,h));
      float temperature=(1.-age)*.67+grit*.45-.3*abs(q.x);
      float fire=smoothstep(.22,.91,h)*(1.-smoothstep(.19,.62,age));
      col=mix(vec3(.026,.022,.021)*(grit+.5),temp(temperature),fire);
      alpha=a*fade*(.51+.39*grit);
    `,{segments:13}),O&&E(1,2,`
        float spread=1.-exp(-evt*5.4);
        pos=vec3(position.x*3.14*spread,.016,position.y*3.14*spread);
        life.x=(1.-smoothstep(min(1.62,.79*period),period,evt))*smoothstep(.0,.16,evt);
      `,`
        float r=length(q);
        if(r>1.)discard;
        vec3 p=vec3(q*8.15,origin);
        float crags=field(p);
        float ash=pow(max(0.,1.-r),.64);
        float heat=1.-smoothstep(.0,1.81,evt);
        float seam=pow(1.-abs(n(p*3.36)*2.-1.),13.);
        float coals=pow(crags,3.)*heat*(.41+4.54*seam);
        col=vec3(.014,.009,.006)*crags+tint*coals;
        alpha=fade*(1.-smoothstep(.37,.88,r+.47*(crags-.5)));
      `)),e==="sparks"||e==="burst"||M){let X=d==="vortex",R=!c&&e==="sparks"&&n(37,209,230,289,299,311,314,316,339,344,394,523,973),Z=c&&!X&&!h&&!m,D=e==="burst"?570:X?815:u?1320:M?236:R?692:c?317:612,_=X?`
      float spin=tau*b+time*(1.9+1.6*e)+u*4.;
      float r=.36+.94*u+.51*u*u+.94*pow(c,1.3)+.58*(1.-u)*e;
      pos.xz=polar(spin)*r;
      pos.xz+=polar(spin*1.04-1.6*time)*(.13+.21*u)*turbulence;
      pos.xz+=air*u*u*(.13+.34*e);
      pos.y=.14+u*(4.88+1.26*f);
    `:m?`
      pos=vec3(-2.87+u*6.1,1.54+u*u*1.31,0.);
      pos.yz+=polar(angle)*u*(.21+1.36*c);
      pos.xz+=air*u*u*.38;
    `:u?`
      pos.xz=vec2(16.*(u-.5),8.*(e-.5))+air*(u-.5);
      pos.y=.17+b*b*4.73+sin(9.*u+d*9.)*.13*turbulence;
    `:h||R||M?`
      float power=${M?"1.99":R?"3.83":"4.04"};
      float travel=(1.-exp(-u*3.79))*power;
      pos.xz=polar(angle)*travel*(.23+.82*c);
      pos.xz+=air*u*u*.22;
      pos.y=${M?".13":".61"}+travel*(.32+.81*e)-power*u*u*2.08;
      ${R?"pos.x+=.66*travel;pos.x-=1.52;pos.y+=.46;":""}
      ${n(214,215)?"pos.y+=2.66;":""}
      if(pos.y<0.)pos.y=-.17*pos.y*exp(-abs(pos.y));
    `:`
      
      pos.xz=polar(angle+.93*u)*(.29+pow(c,.85)*(.68+u*1.36));
      pos.xz+=.18*polar(u*8.34+time*2.4+angle)*turbulence;
      pos.xz+=air*(u*u)*(.26+.41*e);
      pos.y=.04+u*(3.52+1.66*f);
      ${Z?"pos*=.88;":""}
    `;E(D*f,11,`
      float angle=tau*b,rate=.34+.41*d;
      ${R?"rate=.95+.54*d;":""}
      ${m?"rate+=.68;":""}
      float cycle=fract(a+t*rate),exposure=.018+.022*pow(f,2.);
      ${h?"cycle=(evt-a*.19)/(1.11+.95*d);rate=1./(1.11+.95*d);":""}
      ${M&&!u?"cycle=(fract(t*.57)-a*.04)*1.58;rate=.9;":""}
      ${R?"cycle=fract(t*1.29-a*.053)*(.92+.64*d);rate=1.29*(.92+.64*d);":""}
      float alive=smoothstep(.0,.072,cycle)*(1.-smoothstep(.59,1.,cycle));
      vec3 p0=vec3(.0);
      for(int k=0;k<2;k++){
        float lag=k==0?exposure:0.;
        float u=sat(cycle-lag*rate),time=t-lag;
        ${_}
        if(k==0)p0=pos;
      }
      vec2 delta=(mv(pos).xy-mv(p0).xy)/scaleOf();
      float speed=length(delta);
      vec2 along=speed>.0001?delta/speed:vec2(0.,1.);
      float size=(.008+.017*pow(d,4.))*(.67+.4*e);
      float trail=.5*speed*(.11+.89*c)*${M?".37":"1."};
      pos=mix(p0,pos,.5);
      offset=along*position.x*(trail+size*1.75)+vec2(-along.y,along.x)*position.y*size*2.1;
      life=vec4(alive,cycle,trail/size,1.41*d);
      patchData.x=.54+.46*sin(angle*41.+t*7.+c*23.);
    `,`
      float lead=(abs(q.x)*(s+1.75)-s)*.76;
      float r=length(vec2(max(.0,lead),q.y*2.1));
      float taper=.64+.36*q.x;
      float pin=exp(-r*r*5.61);
      float trail=exp(-r*r*1.38);
      trail*=.84+.16*smoothstep(-.63,.88,q.x);
      float flicker=.54+.48*patchData.x;
      float intensity=flicker*taper*(.51+.57*h);
      alpha=fade*intensity*(pin+.49*trail);
      col=temp(.62+.39*(1.-age)+.12*q.x+.21*pin)*(1.02+.72*intensity);
      ${M||b?"col=mix(shade*.44,tint*.83,patchData.x);alpha*=1.24;":""}
    `,{textured:!1,add:!M&&!b})}return(X,R=0,Z=0)=>{ie.seconds.value=X,ie.air.value.set(R,Z)}}import*as bo from"three";function rs(s,t){let e=Na(s);return t.map(a=>{let o=t.filter(d=>!d.passes&&d!==a&&Math.abs(d.hit-a.hit)<.288),l=e?Wo(s,a.hit,...a.uv):1,f=0;for(let d of o){let n=(d.hit-a.hit)/.177,h=d.uv[0]-a.uv[0],w=d.uv[1]-a.uv[1];f+=Math.exp(-n*n-.44*(h*h+w*w))}let p=e&&!a.passes&&l<=0,c=(p?1.52:1)/Math.sqrt(1+.77*f);return{gain:a.passes?0:c,breach:p,rest:l}})}function Cn(s,t,e){let{guard:a,gates:o}=e,l=t.quality==="eco"?Math.max(2,t.lod|0):t.lod|0,f=t.style==="cinematic",p=t.style==="natural",c=t.element==="Water"||t.element==="Ice",d=t.element==="Lightning",n=t.element==="Air"||t.element==="Arcane"||t.element==="Cosmos",h=["Fire","Earth","Metal"].includes(t.element),w=Math.max(1,t.count||1),G=Math.min(1.7,Math.max(.15,t.density??1)),M=Math.max(4,Math.round((f?13:9)*G*Math.min(1,Math.sqrt(12/w)))),v=(ie,ae)=>{ie.name=ae},T=["#48d5ff","#b599ff","#ffbf56","#78d8ef","#c26dff"],A="vec3("+new bo.Color(T[["honeycomb","glass","sigil","frost","lattice"].indexOf(t.target)]||t.colors[1]).toArray().map(ie=>ie.toFixed(5)).join(",")+")",S=`
    float stress=glyph.x,crack=glyph.y;
    vec3 anchor=travel(1.);
    vec3 incoming=forward(1.);
    vec3 n=${a?"normalize(vec3(-.6,.0,.8))":"-incoming"};
    vec3 tangent=normalize(cross(n,abs(n.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.)));
    vec3 binormal=cross(n,tangent);
    float hitTime=clock-glyph.w;
    float age=hitTime/min(.96,norm*.301);
  `,k=l===0?2:1,u=l>1?1:3,x=l>1?3:M,b=s(new bo.PlaneGeometry(1,1,[60,42,26,15][l],1),k+x+u,`
    ${S}
    bool charging=order0>=${k+x}.;
    if(charging?(dt<.01||dt>.34):(age<=0.||age>=1.||stress<=.0)){
      vis=0.;gl_Position=vec4(2.,2.,2.,1.);return;
    }
    float u=uv.x,across=uv.y*2.-1.;
    float i=order0-${k}.;
    float r0=hash(21.*seq+.382*i),r1=hash(56.*seq+i*31.1+11.);
    float r2=hash(9.*seq+i*3.4+3.01),r3=hash(15.*seq+i*8.01+18.);
    float phi=(i+.78*r0)*tau/${x}.;
    vec3 point,derivative;
    float size,arcType;
    if(i>=${x}.){
      // A converging helix is released into the first third of the actual
      // flight curve. The launch glow dies behind the advancing arrow.
      float growth=smoothstep(.014,.22,dt);
      float open=smoothstep(.185,.34,dt);
      float flight=phase*(1.-u);
      vec3 dir=forward(flight);
      vec3 side=normalize(cross(dir,abs(dir.y)>.92?vec3(.0,.0,1.):vec3(.0,1.,.0)));
      vec3 vertical=cross(dir,side);
      float a=tau*(i/${u}.+1.48*u+.5*growth)+seq;
      float radius=(.138+.866*u)*unit*(1.12-.66*growth+.32*open);
      vec3 radial=cos(a)*side+sin(a)*vertical;
      point=travel(flight)+radial*radius-dir*(.06+.71*u*(1.-open))*unit;
      derivative=radius*tau*1.48*(-sin(a)*side+cos(a)*vertical)-dir*(.71+6.*phase)+radial*.52;
      size=.099*unit*max(.001,sin(u*3.141593));
      vis=smoothstep(.01,.123,dt)*(1.-smoothstep(.184,.34,dt))*${o?".5":"1."};
      arcType=2.;
    }else if(i<0.){
      // Broken, curling shock fronts expand along the surface. The return
      // front bends toward the caster, not back through the shield.
      float v=sat(age-${k>1?"order0*.074":".0"});
      float bend=1.-exp(-v*4.6);
      float a=tau*u+angle+.57*bend;
      float fluting=sin(9.*a+v*5.)+.72*cos(14.*a-v*8.);
      float radius=(.075+bend*(2.08-.53*order0))*(1.+.037*fluting*chaos)*(.79+.32*unit+.19*crack);
      vec3 radial=tangent*cos(a)+binormal*sin(a);
      float height=.072+(.177+.13*fluting)*bend+order0*.68*bend;
      point=anchor+radial*radius+n*height;
      derivative=binormal*cos(a)-tangent*sin(a);
      size=max(.015,.081+.257*(1.-bend)+.052*fluting)*(.73+.34*crack);
      vis=(.61+.28*cos(a*7.+angle+5.*v))*smoothstep(.0,.113,v)*(1.-smoothstep(.162,.87,v))*stress;
      arcType=0.;
    }else{
      // Ballistic launch in the reflected half-space. Long, bright strokes
      // become thinner as they corkscrew away and settle under gravity.
      float lag=r3*.074;
      float lifespan=.49+.47*r2;
      float v=sat((age-lag)/lifespan);
      float f=max(0.,v-u*(.12+.32*r1)*(.58+.42*(1.-v)));
      float expansion=1.-exp(-f*2.83);
      float yaw=phi+expansion*${n?"2.1":c?".56":".315"}*(r3-.28)*chaos;
      vec3 radial=tangent*cos(yaw)+binormal*sin(yaw);
      vec3 scatter=reflect(incoming,n);
      vec3 dir=radial*(.47+1.03*r3)+n*(.17+.73*r2)+scatter*(.31+.47*r0);
      float speed=(1.27+1.87*r1)*(.75+.33*unit+.34*crack);
      float gravity=${c?"2.95":n?".23":"1.42"};
      point=anchor+expansion*dir*speed;
      point.y+=f*(.36-f*gravity);
      point.xz+=wind*(.039*f*f);
      ${d?"point+=.088*radial*chaos*(hash(floor(u*14.+clock*11.)+seq+i)-.5);":""}
      derivative=dir*(2.83*(1.-expansion)*speed);
      derivative.y+=.36-f*2.*gravity;
      size=(.031+.138*r0*r0)*unit*(1.-.86*u)*(.99+.83*crack);
      float cut=smoothstep(.0,.055,f)*(1.-smoothstep(.26,1.,v));
      vis=cut*stress*(.73+.33*r1);
      arcType=1.;
    }
    vec4 projected=modelViewMatrix*vec4(point,1.);
    vec2 h=(modelViewMatrix*vec4(derivative,.0)).xy;
    vec2 perp=vec2(-h.y,h.x)/max(.0001,length(h));
    projected.xy+=perp*size*across*length(modelViewMatrix[0].xyz);
    vis*=smoothstep(.0,.23,point.y)*${p?".69":"1."};
    vState=vec4(u,across,arcType,r3);
    gl_Position=projectionMatrix*projected;
  `,`
    float r=abs(vState.y),u=vState.x;
    float roll=exp(-r*r*5.),core=exp(-r*9.);
    if(vState.z<.5){
      vec2 uv0=polar(tau*u)*4.1-clock*.94;
      float flame=${l<2?"cloud(uv0+vState.y*.43)":"grain(uv0)"};
      float contour=abs(vState.y+(flame-.51)*.68);
      float caustic=.92*exp(-contour*14.)+.26*exp(-contour*3.);
      alpha=caustic*(.21+1.18*flame)*(1.-smoothstep(.68,1.,r));
      col=mix(${A},c2,.24+.19*core)*1.61;
    }else{
      float taper=1.-smoothstep(.11,.98,u);
      float drop=exp(-pow(9.*u,2.)-r*r*4.);
      float jet=(.71*roll+.72*core)*taper;
      alpha=vState.z>1.5?(.18*roll+.65*core)*sin(3.141592*u):jet+.54*drop;
      col=mix(c1,c2,.32+.43*core)*(1.36+.56*vState.w+drop);
      ${a?"if(vState.z<1.5&&vState.w>.54)col=mix(col,"+A+"*1.66,.73);":""}
    }
  `,7,!0);if(v(b,"Reflected pressure \xB7 spiral charge"),l>=2)return;let F=s(new bo.PlaneGeometry(1,1),2,`
    ${S}
    bool trail=order0<.5;
    if(!trail&&(age<=0.||age>=1.||stress<=.0)){vis=0.;gl_Position=vec4(2.,2.,2.,1.);return;}
    float t=sat(age);
    float surge=(1.-exp(-t*7.7));
    vec3 center=trail?travel(phase):anchor;
    float height=max(.1,center.y);
    float radius=trail?1.18+height*.18:1.04+surge*(1.64+.88*crack);
    float modulation=1./(1.+.15*height*height);
    vec2 stretch=vec2(.9,1.39);
    vec2 spot=position.xy*2.*stretch*radius;
    center.xz+=vec2(.8*spot.x-.6*spot.y,.6*spot.x+.8*spot.y);
    center.y=.085;
    vis=trail?life*modulation*(.18+.21*charge)/sqrt(number):
      stress*smoothstep(.0,.09,t)*(1.-smoothstep(.17,.95,t))*(.32+.54*modulation)/max(1.,sqrt(number*.54));
    vState.x=order0;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(center,1.);
  `,`
    float g=grain(p*7.+seed+clock*.61);
    float glow=exp(-d*d*5.7);
    float band=exp(-abs(d-.54+.054*g)*21.);
    float ripple=exp(-abs(d-.53+.075*g)*5.);
    alpha=(.56*glow+.076*band+.139*ripple)*(.66+.51*g)*(1.-smoothstep(.71,.99,d));
    col=vState.x<.5?mix(c1,c2,.25):mix(c1,${A},.58);
  `,1,!0);v(F,"Incident and reflected caustics");let z=l===0?7:4,O=s(new bo.PlaneGeometry(1,1),z,`
    ${S}
    if(age<=0.||age>=1.||stress<=.0){vis=0.;gl_Position=vec4(2.,2.,2.,1.);return;}
    float id=seq*37.+order0;
    float time=sat(age);
    float turn=tau*(order0/${z}.+.15*hash(id)+.066*time);
    float reach=.19+(1.-exp(-time*3.7))*(.83+hash(id+1.1));
    float size=(.31+.91*time)*(.64+.55*hash(id+2.4))*(.71+.28*unit+.22*crack);
    vec3 P=anchor+reach*(cos(turn)*tangent+sin(turn)*binormal+n*.38);
    P.xz+=wind*.097*time*time;
    P.y+=time*(.17+.74*hash(id+3.1));
    vec4 proj=modelViewMatrix*vec4(P,1.);
    proj.xy+=position.xy*2.*size*length(modelViewMatrix[0].xyz);
    vis=stress*smoothstep(.005,.14,time)*(1.-smoothstep(.23,.99,time))*smoothstep(.0,.23,P.y);
    vState=vec4(hash(id),time,turn,crack);
    gl_Position=projectionMatrix*proj;
  `,`
    vec2 world=p*1.47+vState.x*39.-vec2(.29,.83)*vState.y;
    float billow=cloud(world-.37*grain(world*2.1));
    float sd=d-.39-(billow-.39)*.84;
    float frost0=1.-smoothstep(-.24,.32,sd);
    alpha=frost0*mix(.113,.49,billow)*(.75+.26*vState.w)*(1.-smoothstep(.71,1.,d));
    vec3 fog=${h?"mix(c0*.096,vec3(.13,.135,.18),billow)":"mix(c0*.43,"+A+"*.48,billow)"};
    vec3 highlight=mix(c1,c2,.54);
    col=fog+highlight*(.06+.42*exp(-abs(sd+.036)*13.))*exp(-vState.y*2.);
  `,6,!1);v(O,"Rolling wake"),O.userData.afterContact=!0}import*as st from"three";import*as Ia from"three";function Vn(s,t,e,a){let o=new Ia.InstancedBufferGeometry().copy(new Ia.PlaneGeometry(2,2));o.instanceCount=2;let l=new Ia.Mesh(o,new Ia.ShaderMaterial({uniforms:t,transparent:!0,side:Ia.DoubleSide,forceSinglePass:!0,depthWrite:!1,vertexShader:`
      varying vec2 uv0;
      varying float front;
      void main(){
        front=float(gl_InstanceID);
        uv0=3.12*position.xy;
        vec3 p=vec3(${Mo.map(f=>f.toFixed(4)).join(",")});
        p+=vec3(.8*uv0.x,uv0.y,.6*uv0.x)+vec3(-.6,.0,.8)*mix(-.22,.14,front);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,fragmentShader:`
      varying vec2 uv0;
      varying float front;
      uniform float tick,base,flare;
      uniform vec3 tint,white;
      float sat(float x){return clamp(x,0.,1.);}
      float stroke(float x,float w){
        float aa=max(.002,.67*fwidth(x));
        return min(1.,w*1.7/aa)*(1.-smoothstep(max(.0,w-aa),w+aa,abs(x)));
      }
      void main(){
        vec2 P=uv0;
        float a=atan(P.y,P.x+1.e-5);
        vec2 box=abs(P)-vec2(2.07);
        float h=${e?"length(max(box,vec2(0.)))+min(max(box.x,box.y),0.)-.28":"length(P)-2.345"};
        float d=h-mix(.068,.164,front);
        float u=a/6.2831853+.5;
        float on=smoothstep(.04,.16,tick/base);
        // Rigid quads on glass, running tessellations around the curved
        // shields. Counter-rotation is purely emissive.
        float cell=fract(u*${e?"8.":"12."}+.5${e?"":"+.135*tick*(2.*front-1.)"});
        float glyph=abs(cell-.5);
        float spark=pow(.5+.5*cos(3.*a+tick*3.1),8.);
        float window=1.-smoothstep(.295,.397,glyph);
        float rail=stroke(d,.009)*(.24+.54*window);
        float trim=stroke(d-.066,.006)*window;
        float label=stroke(abs(d-.034)+.42*glyph-.078,.013);
        float fringe=stroke(glyph-.326,.021)*(1.-smoothstep(.105,.18,abs(d)));
        float timer=abs(fract(u*96.)-.5);
        float ticks=(1.-smoothstep(.04,.17,timer))*(1.-smoothstep(.028,.052,abs(d-.033)));
        float halo=exp(-abs(d)*11.);
        float fire=pow(.5+.5*cos(6.*a-${a===3?"2.6":"4.2"}*tick+front*2.7),15.);
        float sparkEdge=halo*(.18+.48*spark+.61*fire);
        float border=rail+.57*trim+.36*fringe+.42*ticks;
        float opacity=sat(border+label+.34*sparkEdge);
        if(h<-.046||opacity<.005)discard;
        vec3 cold=mix(.29*tint,.64*tint+.22*white,front);
        vec3 hot=mix(tint,white,.48);
        vec3 col=cold*(.42+.67*border+.56*sparkEdge)+hot*(.46*label+.53*fire+.76*flare);
        gl_FragColor=vec4(col,opacity*on);
        #include <colorspace_fragment>
      }`}));l.name="Pressure rail",l.renderOrder=3,l.frustumCulled=!1,s.add(l)}import*as Vt from"three";var In=["none","honeycomb","glass","sigil","frost","lattice"];function jn(s,t,e=rs(t,Ua(t))){let a=[64,48,32,20][t.lod]||48,o=hs,l=["glass","frost"].includes(t.target),f=In.indexOf(t.target),p=new Vt.PlaneGeometry(2*o,2*o,a,a),c=p.attributes.position;for(let F=0;F<c.count;F++)c.setXYZ(F,...ms(c.getX(F),c.getY(F),t.target));p.computeVertexNormals();let d=Ua(t).filter(F=>!F.passes),n=Array.from({length:eo},(F,z)=>{let O=d[z];return O?new Vt.Vector4(...O.uv,O.hit,z+(e[O.i].breach?64:0)):new Vt.Vector4(0,0,1e4,0)}),h=["#5dd4ff","#5dd4ff","#9a8aff","#ffd177","#95efed","#ca87ff"][f],w=F=>({value:F}),G={tick:w(0),flare:w(0),base:w(d[0].base),contacts:w(n),amount:w(d.length),power:w(t.damagePerHit??.39),repair:w(t.healing??0),reach:w(t.woundRadius??.68),tint:w(new Vt.Color(h)),wound:w(new Vt.Color(t.colors[1])),white:w(new Vt.Color(t.colors[2]))},M=t.lod>1||t.quality==="eco";M||Vn(s,G,l,f);let v=new Vt.ShaderMaterial({uniforms:G,transparent:!0,side:Vt.DoubleSide,forceSinglePass:!0,depthWrite:!1,toneMapped:!1,vertexShader:`
    varying vec2 P;
    varying float edgeLight;
    void main(){
      P=(uv-.5)*4.72;
      vec4 mv=modelViewMatrix*vec4(position,1.);
      edgeLight=pow(1.-clamp(abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))),.0,1.),2.);
      gl_Position=projectionMatrix*mv;
    }`,fragmentShader:`
    varying vec2 P;
    varying float edgeLight;
    uniform vec4 contacts[${eo}];
    uniform float tick,amount,power,repair,reach,base;
    uniform vec3 tint,wound,white;
    float sat(float x){return clamp(x,0.,1.);}
    float hash(vec2 p){
      vec3 a=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
      a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);
    }
    float grain(vec2 p){
      vec2 f=fract(p),k=floor(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(k),hash(k+vec2(1.,0.)),f.x),mix(hash(k+vec2(0.,1.)),hash(k+1.),f.x),f.y);
    }
    float ink(float d,float w){
      float a=max(.001,.7*fwidth(d));
      return (1.-smoothstep(max(.0,w-a),w+a,abs(d)))*min(1.,1.98*w/a);
    }
    float gleam(float d,float w){return w/(abs(d)+w);}
    void main(){
      // Build the field from its natural boundary inwards. Only optics
      // animate. The physical face stays fixed for picking and ballistics.
      float r=length(P),a=atan(P.y,P.x+.00001);
      vec2 q=abs(P)-vec2(2.07);
      float clip=${l?"length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-.28":"r-2.345"};
      if(clip>.001)discard;
      vec2 pq=P*${f===5?"4.2":"3.19"};
      vec2 cell=vec2(1.,1.7320508);
      vec2 h1=mod(pq,cell)-.5*cell,h2=mod(pq+.5*cell,cell)-.5*cell;
      vec2 hex=dot(h1,h1)<dot(h2,h2)?h1:h2;
      vec2 center=pq-hex;
      float rnd=hash(floor(center*3.1));
      vec2 d=abs(hex);
      float border=.5-max(d.x,dot(d,vec2(.5,.8660254)));
      float grid=ink(border,.009);
      float fine=ink(border-.078,.005);
      float v0=grain(P*6.6);
      float v1=${M?"v0":"grain(P*21.+v0*1.72)"};
      float ornament=0.;
      float m=0.;
      ${f===1?`
        m=.34*grid+.066*fine+.045*rnd+.088*pow(1.-sat(border*2.),5.);
        float relay=smoothstep(.86,1.,sin(tick*5.-3.2*r+5.1*rnd));
        m+=relay*(.052+.41*grid);
        ornament=.25*step(.91,rnd)*ink(length(hex)-.3,.018);
      `:f===2?`
        m=.028*grid+.045*pow(.5+.5*sin(P.x*5.-3.*P.y+v0*.5),7.)+.135*pow(.5+.5*cos(P.x-1.6*P.y),53.);
        float facets=grain(P*1.72+v0*.62);
        m+=.096*exp(-abs(facets-.51)*21.)+.036*facets;
        ornament=.4*ink(clip+.21,.006)+.09*ink(clip+.27,.003);
      `:f===3?`
        float tile=abs(fract(a*4.45634)-.5);
        float glyph=abs(tile-.22)+abs(r-1.93)*1.1;
        m=.46*ink(glyph-.116,.009)+.23*ink(r-1.74,.01)+.37*ink(r-2.12,.01)+.09*grid;
        float seal=cos(6.*a+tick*1.28)*.39+1.23;
        ornament=.68*ink(r-seal,.011)+.36*ink(r-.55,.016);
        vec2 filigree=vec2(abs(fract(a*.95493+tick*.03395)-.5),r);
        ornament+=.34*ink(abs(filigree.x*.72)+abs(r-.67)-.34,.009);
      `:f===4?`
        float iceVein=grain(P*2.7+v0*1.47);
        m=.071+.16*pow(v1,3.)+.57*ink(iceVein-.44,.018)+.12*grid+.22*pow(1.-sat(-clip*1.8),4.);
        m+=.19*pow(sat(1.-abs(iceVein-.39)*4.),3.);
        ornament=.09*pow(abs(sin(17.*P.y+18.*iceVein)),9.);
      `:`
        float strands=abs(fract(P.x*2.+P.y+v0*.14)-.5);
        float crossbar=abs(fract(P.x*2.-P.y-v0*.14)-.5);
        m=.14*ink(strands,.012)+.23*ink(crossbar,.009)+.035*fine;
        ornament=.46*ink(strands+crossbar-.113,.022);
      `}
      float rim=ink(clip+.036,.019)+.41*ink(clip+.128,.008)+.24*gleam(clip+.05,.052);
      rim+=step(-.166,clip)*step(.77,fract((a+3.141592)*15.2789))*.27;
      float loss=0.,shock=0.,sizzle=0.,scar=0.,pulse=0.;
      float arcLight=0.,incoming=0.,feedback=0.,breach=0.;
      float arrivalWidth=.102*base;
      float cellWidth=max(.006,.82*fwidth(r));
      for(int i=0;i<${eo};++i){
        if(float(i)>=amount)break;
        vec4 eventData=contacts[i];
        float age=tick-eventData.z;
        if(age< -arrivalWidth)break;
        vec2 vec=P-eventData.xy;
        float r2=dot(vec,vec),u=r2/(reach*reach);
        // A contracting iris catches reflected light from the approaching
        // tip. No fracture, recoil or integrity update until actual impact.
        if(age<0.){
          float t=-age/arrivalWidth;
          float d=abs(sqrt(r2)-(.14+1.12*t));
          incoming+=(1.-t)*(exp(-d*32.)*.91+exp(-d*7.)*.28+grid*exp(-r2*2.7));
          continue;
        }
        float one=power*exp(-1.42*u)*exp(-age*repair);
        loss+=one;
        if(eventData.w>63.){
          float hole=(.14+.24*smoothstep(.0,.16,age))*(1.-.49*smoothstep(.19,.62,age));
          breach=max(breach,(1.-smoothstep(hole*.72,hole,u))*exp(-repair*age*2.7));
        }
        if(age<.68){
          float radius=sqrt(r2),front=age*6.92;
          feedback+=exp(-age*3.4)*exp(-abs(radius-front)*1.62);
          float damper=exp(-age*5.62);
          float first=abs(radius-front),second=abs(radius-.66*front);
          shock+=damper*(1.31*exp(-first*28.)+.57*exp(-second*18.));
          float strobe=abs(second-.18*v0-.041*v1);
          arcLight+=exp(-strobe/(.014+cellWidth))*exp(-age*3.44);
          arcLight+=exp(-abs(radius-front-.11*v1)*8.)*damper*(.7*v0+.52*v1);
          pulse+=damper*exp(-r2*7.9)*1.84;
          sizzle+=grid*exp(-abs(radius-front)*5.82)*damper*1.53;
        }
        if(u<3.86){
          float dir=atan(vec.y,vec.x+.0001);
          float angle=dir*1.59155+eventData.w*.578+.25*v1+v0*.61+.068*sin(37.*sqrt(r2));
          float fissure=abs(fract(angle)-.5)*sqrt(r2);
          float fork=abs(fract(angle+.36*v0+.097*sin(sqrt(r2)*24.))-.5)*sqrt(r2);
          float seam=exp(-fissure/(.004+cellWidth))+.39*exp(-fork/(.006+cellWidth));
          scar+=one*3.12*seam*smoothstep(.0,.08,age-.057*sqrt(r2));
        }
      }
      float broken=loss+(.106*v1+.052*rnd-.079)*min(1.,loss);
      float lip=exp(-abs(broken-1.)*15.);
      float torn=max(smoothstep(.968,1.031,broken),breach*smoothstep(.48,.82,loss));
      float energy=max(.0,1.-loss);
      float edge=rim+ornament;
      // Opposite travelling sweeps partition the rim into a luminous rail
      // and a denser inner seal, with highlights relayed from each hit.
      float hotArc=pow(.5+.5*cos(a*3.+tick*2.63),10.);
      float trail=exp(-abs(clip+.075)*7.)*(.25+hotArc);
      float depth=exp(-abs(clip+.22)*5.);
      float reflectBand=exp(-abs(dot(P,vec2(.55,.835))+sin(tick*1.34)*2.1)*6.);
      float activation=smoothstep(.0,.187,tick/base);
      float arrival=2.85*activation;
      float scan=exp(-abs(clip+arrival)*12.)*(1.-activation);
      float engage=smoothstep(.0,.1,activation)*(.12+.88*smoothstep(.0,.36,clip+arrival+.16));
      float glow=.109+edge*.79+.47*edgeLight+1.24*m;
      float fracture=sat(scar+lip+(1.-energy)*grid*.82);
      vec3 ice=tint*(.31+glow*.84)+vec3(.016,.038,.071);
      vec3 col=mix(ice,vec3(.012,.009,.038),sat(loss)*.88);
      col+=tint*(shock+sizzle)*.94+vec3(.73,.92,1.)*rim*.39;
      col+=mix(wound,white,.43)*(fracture*1.17+min(.9,pulse));
      col+=white*min(1.05,shock)*.41;
      col+=tint*(.61*trail+.21*depth+.17*reflectBand)+vec3(.69,.85,.98)*rim*hotArc*.56;
      col+=tint*(.21+.83*m+.47*rim)*min(1.,feedback);
      col+=mix(tint,white,.48)*(min(1.,arcLight)*.89+scan*2.14);
      col+=mix(wound,tint,.64)*min(1.,incoming)*1.02;
      float alpha=sat(.092+.136*edgeLight+m+edge+.17*(1.-energy)+.6*fracture+.64*shock+sizzle+pulse)*(1.-torn);
      alpha=sat(alpha+.14*trail+.11*depth+.065*reflectBand+.52*scan+
        min(.81,.29*feedback+.68*arcLight+.49*incoming)*(1.-torn))*(1.-torn*.27);
      alpha*=engage*(1.-smoothstep(-.018,.001,clip))*(1.-torn);
      col*=.84+.16*engage;
      ${t.style==="toon"?"col=floor(col*4.+.45)/4.;alpha=ceil(alpha*6.)/6.;":""}
      ${t.style==="natural"?"alpha*=.85;col*=.91;":""}
      gl_FragColor=vec4(col,alpha);
      #include <colorspace_fragment>
    }`}),T=new Vt.Mesh(p,v);T.userData.pickShield=!0,T.name="Localized impact surface",T.renderOrder=2,s.add(T);let m=new Vt.InstancedBufferGeometry().copy(new Vt.OctahedronGeometry(1)),A=M?9:Math.round(22*k1(t.density)),S=[],k=[],u=[];for(let F of d)for(let z=0;z<A;z++)S.push(z+31.7*F.i),k.push(...F.end,F.hit),u.push((e[F.i].breach?2.36:1.04)+.24*e[F.i].gain);m.instanceCount=S.length,m.setAttribute("mass",new Vt.InstancedBufferAttribute(Float32Array.from(u),1)),m.setAttribute("sparkID",new Vt.InstancedBufferAttribute(Float32Array.from(S),1)),m.setAttribute("origin",new Vt.InstancedBufferAttribute(Float32Array.from(k),4));let x=new Vt.ShaderMaterial({uniforms:G,transparent:!0,depthWrite:!1,side:Vt.DoubleSide,forceSinglePass:!0,vertexShader:`
    attribute float sparkID,mass;attribute vec4 origin;
    uniform float tick;varying float strength;varying vec3 shade;
    void main(){
      float t=tick-origin.w;
      if(t<0.||t>1.){gl_Position=vec4(2.,2.,2.,1.);strength=0.;shade=vec3(0.);return;}
      float a=fract(sin(sparkID*29.+3.)*4375.4),b=fract(cos(sparkID*20.)*8725.3),angle=6.283*a;
      vec3 v=vec3(.8*cos(angle)-.62,sin(angle)+.54,.6*cos(angle)+.92)*(1.8+2.42*b);
      vec3 loc=origin.xyz+t*v;loc.y-=5.81*t*t;
      float life=1.-smoothstep(.15,.55+.45*b,t);
      vec3 delta=position*vec3(.056,.178,.034)*(.45+.56*b)*life*mass;
      float turn=angle+7.*t;
      mat2 spin=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
      delta.xy=spin*delta.xy;delta.xz=spin*delta.xz;
      shade=vec3(a,b,normal.z*.5+.5);
      strength=smoothstep(.0,.11,loc.y)*life;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(loc+delta,1.);
    }`,fragmentShader:`
      uniform vec3 tint,white;
      varying vec3 shade;varying float strength;
      void main(){
        vec3 glass=mix(tint*.16,mix(tint,white,.48),shade.z);
        gl_FragColor=vec4(glass*(.62+1.41*shade.y),strength);
        #include <colorspace_fragment>
      }`}),b=new Vt.Mesh(m,x);return b.name="Ejected prisms",b.frustumCulled=!1,b.renderOrder=8,s.add(b),F=>{G.tick.value=F,b.visible=F>=d[0].hit&&F<d.at(-1).hit+1;let z=0;for(let O of d){let ie=F-O.hit;if(!(ie>.71)){if(ie<0)break;z+=e[O.i].gain*Math.exp(-ie*5.7)}}G.flare.value=Math.min(1,z)}}var k1=s=>Math.max(.5,Math.min(1.7,s??1));function Bn(s,t,{tri:e,bar:a}){let{sin:o,cos:l,PI:f}=Math,p=t<2,c=t===3,d=[14,12,8,6][t]||12,n=s==="bolt",h=n?.058:.036,w=n?-.73:-1.17,G={hawk:[[.17,.063],[.07,.166],[.44,.102],[.75,.001]],broadhead:[[.16,.077],[.004,.197],[.42,.162],[.75,.001]],piercer:[[.17,.063],[.29,.073],[.65,.035],[.75,.001]],leaf:[[.17,.05],[.21,.117],[.34,.174],[.47,.149],[.61,.083],[.75,.001]],bolt:[[.17,.126],[.32,.145],[.49,.129],[.75,.001]],moon:[[.16,.087],[.01,.22],[.36,.157],[.59,.07],[.75,.001]],thorn:[[.18,.081],[.06,.158],[.39,.082],[.28,.157],[.55,.09],[.75,.001]],crystal:[[.16,.056],[.31,.155],[.62,.08],[.75,.001]]}[s]||[[.17,.061],[.3,.14],[.75,.001]];a(w,.17,h,h*.92,h,h*.92,d,.24),a(.032,.19,h*1.25,h*1.73,h*1.25,h*1.73,d,.86),a(w-.071,w,.021,h*1.23,.021,h*1.22,d,.68);for(let v of[w+.014,w+.103,-.026,.108]){let T=h*1.44;a(v,v+.025,T,T,T,T,d,.95)}if(p)for(let v=0;v<7;v++){let T=.023*v-.25;a(T,T+.012,h*1.11,h*1.09,h*1.11,h*1.09,7,.64)}let M=s==="piercer"||s==="crystal"?4:s==="bolt"?3:2;for(let v=0;v<M;v++){let T=f*2*v/M,m=(A,S,k)=>[A,S*l(T)-k*o(T),S*o(T)+k*l(T)];for(let A=1;A<G.length;A++){let[S,k]=G[A-1],[u,x]=G[A];for(let b of[-1,1]){let F=(ie,ae,N,W,U)=>{e(ie,ae,N,U),e(ae,W,N,U)},z=Math.min(.073,Math.abs(.75-S)*.29),O=Math.min(.073,Math.abs(.75-u)*.29);F(m(S,0,z*b),m(S,k*.7,.35*z*b),m(u,0,O*b),m(u,x*.7,.35*O*b),b>0?.66:.42),F(m(S,k*.7,.35*z*b),m(S,k,0),m(u,x*.7,.35*O*b),m(u,x,0),.96)}}}a(.19,.75,.045,.001,.045,.001,5,.82);for(let v=0;v<3;v++){let T=v*f*2/3+.21,m=(S,k,u)=>[S,(h+k)*l(T+u),(h+k)*o(T+u)],A=c?3:p?15:7;for(let S=0;S<A;S++){let k=S/A,u=(S+1)/A,x=n?.292:.482,b=z=>m(w+.137+x*z,0,.24*z),F=z=>m(w+.067+x*z,.123*(1-z**1.72)+.021*o(f*z),.24*z);e(b(k),F(k),F(u),S%4?.64:.84),e(b(k),F(u),b(u),S%4?.54:.88),p&&e(b(k),F(k),F(k+.016),.98)}}}function $n(s,t){let e=Math.max(0,Math.min(29,Math.trunc(t.variant??0))),a=Ua(t),o=Uo(t),l=Na(t),f=rs(t,a),p=l?jn(s,t,f):null,c=t.arrow&&t.arrow!=="native"?"arrow":["arrow","lava","spear","drop","crescent","lance","stone","spike","shard","disk","needle","orb","lance","star","dagger","shadow","disk","arrow","thorn","crescent","bolt","crescent","stone","star","thorn","drop","dagger","orb","star","lance"][e],d=To(t),n=t.style==="cinematic",h=n||t.style==="natural",w=["disk","star","crescent"].includes(c),G=["orb","drop","stone","lava","shadow"].includes(c),M=c==="stone"||c==="lava",v=e===10||e===11,T=!d&&(c==="arrow"||c==="bolt"),m=!w&&!G,A=t.density??1,S=D=>({value:D}),k=t.colors||["#992300","#ff901c","#fff0ad"],u={clock:S(0),wind:S(new st.Vector2),start:S(0),gap:S(0),number:S(1),formation:S(1),duration:S(3),chaos:S(t.turbulence??1),variant:S(e),seed:S((t.seed||t.id||1001)*.61803%29),c0:S(new st.Color(k[0])),c1:S(new st.Color(k[1])),c2:S(new st.Color(k[2]))},x=`
    uniform vec3 c0,c1,c2;
    uniform vec2 wind;
    uniform float clock,start,gap,duration,number,formation,chaos,variant,seed;
    const float tau=6.28318530718;
    float sat(float x){return clamp(x,0.,1.);}
    float hash(float x){return fract(sin(x*71.936+17.213+seed)*7977.1);}
    vec2 polar(float a){return vec2(cos(a),sin(a));}
    varying vec2 coord;
    varying vec3 vLocal,vEye,vNormal;
    varying vec4 vState;
    varying float vis,age0;
  `,[b,F,z]=ri(t).map(D=>D.toFixed(5)),O=`
    attribute vec4 originData,bendA,bendB,endData;
    attribute float index0;
    attribute vec4 glyph;
    float dt,phase,seq=0.,angle=0.,bias=0.,norm,unit,charge,life,impact,archetype;
    vec3 travel(float t){
      float curve=4.*t*(1.-t);
${o?`
      float extra=max(0.,t-1.);t=min(1.,t);curve=max(.0,curve);
      float g=1.-t;
      vec3 p=originData.xyz*(g*g*g)+bendA.xyz*(3.*g*g*t)+bendB.xyz*(3.*g*t*t)+endData.xyz*(t*t*t);
      p+=normalize(endData.xyz-bendB.xyz)*extra*8.;
      float phi=angle+tau*t*bendB.w;
      p.x+=.019*wind.x*curve;
      p.y+=curve*(sin(phi)*bendA.w+.047*chaos*sin(8.7*t+seq*13.));
      p.z+=curve*(cos(phi)*bendA.w+.027*wind.y);
    `:`
      float lift=.88+.16*mod(variant,5.);
      vec3 p;
      // Casting hand on the left. The camera sees the entire ballistic arc.
      if(formation<.5){
        p=vec3(mix(-3.17,3.01,t)-.21*abs(bias)*t,
          1.77+lift*curve+(1.46*t+.26)*bias,
          (.24+.86*t)*sin(angle));
      }else if(formation<1.5){
        p=vec3(mix(-3.21,3.08,t),mix(1.84,.39,t)+lift*curve,0.);
        p.y+=bias*(.97-.48*t);
        p.z+=sin(angle)*.52;
      }else if(formation<2.5){
        float a=angle+t*tau*(1.15+.16*mod(variant,4.));
        vec2 loop=polar(a)*(.6+.49*curve);
        p=vec3(mix(-3.13,3.11,t),1.87+.64*curve+loop.y,loop.x);
      }else if(formation<3.5){
        p=vec3(2.94*bias-1.42*(1.-t)+.67*curve,
          5.38*(1.-t)+.19+.26*curve,
          .99*sin(angle)+.48*cos(angle+2.2*t)*curve);
        p.x=clamp(p.x,-3.84,3.84);
      }else if(formation<4.5){
        float a=angle+t*5.7;
        p=vec3(mix(-3.01,2.93,t)+.45*sin(a*1.63)*curve,
           mix(2.36,1.39,t)+.7*curve+sin(a)*(1.-t)*1.62,
           cos(a)*1.62*(1.-t));
      }else{
        float a=angle-2.95*smoothstep(0.,.61,t);
        float radius=1.81*(1.-smoothstep(.22,1.,t));
        p=vec3(cos(a)*radius+mix(-.75,2.48,smoothstep(.13,1.,t)),
          mix(2.42,.84,smoothstep(.16,1.,t))+sin(a)*radius,
          sin(a+.83)*.72*curve+.4*bias);
      }
      ${d?`
        float totalCols=min(5.,number);
        float row=step(4.5,seq);
        float cols=row>.5?number-5.:totalCols;
        float offset=seq-row*5.-.5*(cols-1.);
        float pitch=offset/max(1.,.5*(cols-1.));
        float crown=number>5.?3.88-row*1.83:3.31;
        float span=offset*min(1.71,6.42/max(1.,cols-1.));
        vec3 portal=vec3(span,crown-.42*pitch*pitch,-1.58+.21*abs(pitch));
        vec3 target=vec3(-2.87+2.42*bias,.29+.57*abs(sin(angle)),1.71);
        if(formation<.5)target.x=2.73*bias-.83;
        else if(formation<1.5)target.x=-.41+1.36*bias;
        else if(formation<2.5)target=vec3(-1.32,.19,1.76);
        else if(formation<3.5)target.x=span-1.47;
        else if(formation<4.5)target.x=.34*bias;
        else target.x=-2.24*bias;
        p=mix(portal,target,t);
        vec2 swirl=polar(angle+t*tau*1.4);
        if(formation>1.5&&formation<2.5)p.xy+=swirl*curve*.54;
        if(formation>3.5)p.xz+=swirl*curve*.48;
        p.x-=curve*(.54+.19*cos(angle));
        p.y+=curve*.26;
      `:""}
      float speed=.014+.007*mod(variant,3.);
      float scatter=hash(seq+seed*3.47);
      p.yz+=(vec2(scatter,hash(14.1+seq))-.5)*curve*.73;
      if(variant==17.)p.yz+=polar(2.1*angle+t*8.7+seed)*curve*.64;
      if(variant==26.)p.y-=.72*curve*(.59+scatter);
      if(variant==20.)p.z+=curve*.54*sin(seq*3.74+seed+t*3.14159);
      p.xz+=wind*(speed*t*t+.029*curve);
      p.xz=clamp(p.xz,vec2(-3.92,-1.97),vec2(3.92,1.97));
      p.y+=chaos*.071*sin(8.7*t+seq*13.+variant)*curve;
    `}
      return p;
    }
    float progress(float u){
      ${o?"if(u>1.&&endData.w>.5)return 1.+(u-1.)*1.41;":""}
      float h=sat(u);
      return h*(${b}+h*(${F}+h*${z}));
    }
    vec3 forward(float at){
      vec3 delta=travel(${o?"endData.w>.5?at+.002:min(at+.002,1.)":"min(at+.002,1.)"})-travel(max(at-.002,0.));
      if(dot(delta.xy,delta.xy)<1e-12)delta.x=.00001;
      return normalize(delta);
    }
    void schedule(){
      seq=index0;
      bias=number>1.?2.*index0/(number-1.)-1.:0.;
      angle=index0*tau/number+.16*variant;
      norm=max(.12,duration-start-gap*(number-1.));
      dt=(clock-start-originData.w)/norm;
      phase=progress((dt-.184)/.515);
      charge=smoothstep(.0,.158,dt)*(1.-smoothstep(.18,.263,dt));
      impact=sat((dt-.699)/.301);
      life=smoothstep(.016,.14,dt)*(1.-smoothstep(.699,.756,dt));
      ${d?`
        float castTime=(clock-start)/norm;
        life=smoothstep(.013,.16,castTime-seq*.004)*(1.-smoothstep(.699,.756,dt));
        charge*=.24;
      `:""}
      ${o?"if(endData.w>.5){impact=0.;life=smoothstep(.016,.14,dt)*(1.-smoothstep(.88,.993,dt));}":""}
      unit=max(.515,1.12-.41*sqrt((number-1.)/9.));
      archetype=hash(seq+variant);
      vState=vec4(phase,charge,impact,archetype);
      age0=dt;
      coord=uv;
      vis=1.;
      vLocal=position;vNormal=normal;vEye=position;
    }
  `,ie=`
    float frost(vec2 p){
      vec3 t=fract(vec3(p.xyx)*.1031);
      t+=dot(t,t.zyx+31.71);
      return fract((t.x+t.y)*t.z);
    }
    float grain(vec2 p){
      vec2 f=fract(p),k=floor(p);f=f*f*(3.-2.*f);
      return mix(mix(frost(k),frost(k+vec2(1.,0.)),f.x),mix(frost(k+vec2(0.,1.)),frost(k+1.),f.x),f.y);
    }
    float cloud(vec2 p){
      mat2 m=mat2(1.74,1.17,-1.17,1.74);
      float s=.54*grain(p);
      p=m*p+4.3;
      s+=.275*grain(p);
      p=m*p+9.1;
      s+=.135*grain(p);
      return s+.05*grain(m*p+5.);
    }
    vec3 heat(float v){
      ${t.style==="toon"?"v=floor(v*4.)*.25;":""}
      vec3 ramp=mix(c0,c1,smoothstep(.05,.56,v));
      ramp=mix(ramp,c2,smoothstep(.51,1.02,v));
      ramp=mix(ramp,vec3(1.),smoothstep(.87,1.5,v)*.41);
      return ramp*(.46+smoothstep(.06,.68,v)*.69+${n?"3.71":"1.1"}*smoothstep(.71,1.74,v));
    }
  `,ae=[];function N(D,_,B,i,r=4,C=!1,g=""){let Y=new st.InstancedBufferGeometry().copy(D);D.dispose();let j=new Float32Array(_*a.length),P=new Float32Array(_*a.length);for(let L=0;L<j.length;L++)j[L]=Math.floor(L/_),P[L]=L%_;Y.setAttribute("index0",new st.InstancedBufferAttribute(j,1)),Y.setAttribute("order0",new st.InstancedBufferAttribute(P,1));function V(L,le){let ee=Float32Array.from(a.flatMap(le));Y.setAttribute(L,new st.InstancedBufferAttribute(ee,4,!1,_))}V("originData",L=>[...L.p0,L.delay]),B.includes("glyph.")&&V("glyph",L=>[f[L.i].gain,+f[L.i].breach,f[L.i].rest,L.hit]),o&&(V("bendA",L=>[...L.p1,L.wave]),V("bendB",L=>[...L.p2,L.spin]),V("endData",L=>[...L.end,+L.passes])),Y.instanceCount=_;let $=new st.ShaderMaterial({uniforms:u,transparent:!0,side:st.DoubleSide,depthWrite:r===5,forceSinglePass:!0,toneMapped:!1,blending:C?st.AdditiveBlending:st.NormalBlending,vertexShader:x+O+"attribute float order0;"+g+`
void main(){schedule();if(dt>1.||`+(d?"clock<start":"dt<0.")+"){vis=0.;gl_Position=vec4(3.,3.,3.,1.);return;}"+B+"}",fragmentShader:x+ie+`
        void main(){
          if(vis<.002) discard;
          vec3 col=c1;
          float alpha=1.;
          vec2 p=coord*2.-1.;
          float d=length(p);
          ${i}
          float opacity0=sat(alpha*vis);
          if(opacity0<.003) discard;
          gl_FragColor=vec4(col,opacity0);
          #include <colorspace_fragment>
        }`}),q=new st.Mesh(Y,$);return q.frustumCulled=!1,q.renderOrder=r,s.add(q),ae.push([q,_]),q}function W(){let D=[],_=[];function B(g,Y,j,P){D.push(...g,...Y,...j),_.push(P,0,P,.5,P,1)}function i(g,Y,j,P,V,$,q=6,L=.65){let le=w?0:Math.PI/q,ee=(ne,ue,fe,y)=>{let I=y*Math.PI*2/q+le;return[ne,Math.cos(I)*ue,Math.sin(I)*fe]};for(let ne=0;ne<q;ne++){let ue=ee(g,j,V,ne),fe=ee(g,j,V,ne+1),y=ee(Y,P,$,ne),I=ee(Y,P,$,ne+1);B(ue,fe,y,L),B(y,fe,I,L),B([g,0,0],fe,ue,L*.46),B([Y,0,0],y,I,L*.72)}}function r(g,Y,j,P,V){let $=[...g,-P],q=[...Y,0],L=[...j,0],le=[...g,P];B($,q,L,V),B(le,L,q,V),B(le,q,$,V*.67),B($,L,le,V*.78)}if(d){let ne=function(H,Q,ce=6){let ge=H.map(([we,Me,Te,qe],Pe)=>{let Ve=H[Math.max(0,Pe-1)],_e=H[Math.min(H.length-1,Pe+1)],We=Math.hypot(_e[1]-Ve[1],_e[0]-Ve[0]),ze=Te*(_e[1]-Ve[1])/We,ke=Te*(Ve[0]-_e[0])/We;return[[we-ze,(Me-ke)*Q,0],[we-.2*ze,(Me-.2*ke)*Q,qe],[we+ze,(Me+ke)*Q,0],[we-.2*ze,(Me-.2*ke)*Q,-qe]]});for(let we=1;we<ge.length;we++)for(let Me=0;Me<4;Me++){let Te=ge[we-1],qe=ge[we],Pe=(Me+1)%4,Ve=Me===0||Me===3?ce:ce===6?7:6;B(Te[Me],Te[Pe],qe[Me],Ve),H[we][2]&&B(qe[Me],Te[Pe],qe[Pe],Ve)}},ue=function(H,Q,ce,ge,we=6){for(let Me of[-1,1]){let Te=(qe,Pe,Ve)=>[H+Q*Pe*Math.cos(qe*2*Math.PI/we),ce*Pe*Math.sin(qe*2*Math.PI/we),Me*ge*Ve];for(let qe=0;qe<we;qe++)ee(Te(qe,1,.38),Te(qe+1,1,.38),Te(qe,.73,.77),Te(qe+1,.73,.77),qe%2?7:6),ee(Te(qe,.73,.77),Te(qe+1,.73,.77),Te(qe,.57,.81),Te(qe+1,.57,.81),10),B(Te(qe,.57,.81),Te(qe+1,.57,.81),[H,0,Me*ge],8)}},g=e===12,Y=e===20,j=Math.min(3,Math.max(0,Math.floor(t.lod||0))),P=h&&j<2,V=j>1?6:P?10:8,$=g?1.57:Y?1.44:1.75,L=(g?[[-.21,.117,.069],[-.046,.204,.085],[.059,.146,.067],[.177,.194,.073],[.26,.139,.064],[.63,.151,.055],[.79,.139,.043],[.93,.051,.022],[1,0,0]]:Y?[[-.21,.123,.064],[-.045,.24,.093],[.08,.226,.083],[.129,.161,.071],[.19,.197,.073],[.69,.176,.059],[.82,.158,.053],[.89,.083,.027],[1,0,0]]:[[-.21,.113,.067],[.01,.159,.077],[.16,.101,.056],[.58,.079,.047],[.64,.162,.065],[.68,.125,.061],[.72,.143,.057],[.92,.059,.028],[1,0,0]]).map(([H,Q,ce])=>[H<0?H:H*$,Q,ce]),le=[[0,.59],[.069,.6],[.164,.61],[.287,1],[.704,.72],[1,.008]],ee=(H,Q,ce,ge,we)=>{B(H,Q,ce,we),B(ce,Q,ge,we)};for(let H of[-1,1])for(let Q of[-1,1]){let ce=([ge,we,Me],Te)=>[ge,we*H*le[Te][0],Me*Q*le[Te][1]];for(let ge=1;ge<L.length;ge++)for(let we=0;we<le.length-1;we++){let Me=L[ge-1],Te=L[ge],qe=[2,1,3,4,5][we],Pe=ce(Me,we),Ve=ce(Me,we+1),_e=ce(Te,we),We=ce(Te,we+1);B(Pe,Ve,_e,qe),Te[1]&&B(_e,Ve,We,qe)}}for(let H of[-1,1])if(ne(g?[[-.222,0,.079,.085],[-.228,.16,.098,.091],[-.188,.31,.063,.065],[-.058,.465,.05,.044],[.139,.575,0,0]]:Y?[[-.22,0,.12,.113],[-.24,.19,.102,.094],[-.272,.32,.073,.079],[-.238,.452,.089,.057],[-.078,.552,0,0]]:[[-.206,0,.101,.083],[-.191,.157,.068,.071],[-.232,.26,.061,.061],[-.356,.402,.043,.039],[-.56,.511,0,0]],H),ne([[-.193,.046,.069,.096],[-.112,.187,.055,.079],[.027,.255,.047,.063],[g?.281:Y?.212:.362,g?.411:Y?.336:.263,0,0]],H,7),ne([[-.23,.09,.059,.071],[-.347,.175,.057,.058],[-.407,.25,.04,.034],[g?-.392:Y?-.541:-.661,g?.413:.322,0,0]],H),j<3)for(let Q of[-1,1]){let ce=(Ve,_e,We)=>[Ve,_e*H,We*Q],ge=ce(-.182,.03,.111),we=ce(.044,.144,.078),Me=ce(.104,.091,.092),Te=ce(.347,.037,.074),qe=ce(.104,.068,.089),Pe=ce(.023,.096,.088);ee(ge,we,Pe,Me,6),ee(Pe,Me,qe,Te,10),P&&(B(ce(.14,.059,.088),ce(.238,.015,.066),ce(.447,.015,.064),10),B(ce(-.054,.16,.071),ce(.071,.169,.054),ce(.213,.13,.057),7))}i(-.866,-.328,.057,.074,.054,.071,V,9),i(-.39,-.349,.075,.088,.073,.083,V,6),i(-.348,-.289,.085,.133,.085,.119,V,7),i(-.289,-.108,.133,.111,.117,.093,V,6),i(-.9,-.831,.085,.061,.078,.061,V,7);let fe=g?8:Y?7:10,y=(H,Q)=>{let ce=.062+(Q+.842)*.032;return[Q,ce*Math.cos(H),ce*Math.sin(H)]},I=fe*(P?10:6);for(let H=0;H<I;H++){let Q=H*2*Math.PI*fe/I,ce=(H+1)*2*Math.PI*fe/I,ge=-.839+.432*H/I,we=ge+.432/I;ee(y(Q,ge),y(Q,ge+.023),y(ce,we),y(ce,we+.023),10)}if(ue(-.213,.199,.171,.172,Y?8:6),ue(-.902,.108,.122,.115,4),i(-1.073,-.95,.002,.066,.002,.067,6,6),P&&Y)for(let H of[-1,1])for(let Q of[-1,1])for(let ce=0;ce<4;ce++){let ge=.41+ce*.13,we=Q*(.071-ce*.002);B([ge,.049*H,we],[ge+.084,.066*H,we],[ge+.018,.079*H,we],10)}}else if(G){let g=M?new st.IcosahedronGeometry(.348,h?5:1):new st.SphereGeometry(.31,h?32:14,h?22:9),Y=g.attributes.position;for(let j=0;j<Y.count;j++){let P=Y.getX(j),V=Y.getY(j),$=Y.getZ(j),q=M?1+.16*Math.cos(17.27*P+3.1*e)*Math.sin(29*V-7*$)+.091*Math.cos(27*$+19*P):1;c==="drop"&&(q=.9+P*.91),Y.setXYZ(j,P*(c==="drop"?1.65:1),V*q,$*q)}return g.computeVertexNormals(),g}else if(w)if(c==="crescent")for(let g=0;g<20;g++){let Y=(g/20-.5)*Math.PI*1.35,j=((g+1)/20-.5)*Math.PI*1.35,P=$=>[(Math.cos($)-.42)*.28-.073,Math.sin($)*.43,0],V=$=>[(Math.cos($)-.42)*.54,Math.sin($)*.54,0];B(V(Y),V(j),P(Y),.97),B(P(Y),V(j),P(j),.82)}else{let g=c==="star"?e===13?5:e===28?7:9:18,Y=c==="star"?.57:.44,j=(P,V,$=0)=>[Math.cos(P*Math.PI*2/g)*V,Math.sin(P*Math.PI*2/g)*V,$];for(let P=0;P<g;++P){let V=j(P,.18),$=j(P+.5,Y),q=j(P+1,.18),L=j(P+.64,.18,.116),le=j(P+.64,.18,-.116);B(V,$,L,.91),B(V,le,$,.91),B(q,L,$,.63),B(q,$,le,.63),B(V,q,L,.43),B(V,le,q,.43)}}else if(T)Bn(!t.arrow||t.arrow==="native"?e===17?"bolt":"hawk":t.arrow,t.lod??0,{tri:B,bar:i});else{let g=c==="dagger"||c==="needle",Y=c==="spike"||c==="shard"||c==="thorn",j=Y?.256:c==="needle"?.045:g?.123:.161,P=g?.51:Y?.55:.84;if(i(-P,-.16,.025,j,.025,j*.7,Y?6:4,.49),i(-.16,P,j,.002,j*.7,.002,Y?6:4,.76),!Y&&c!=="needle"){i(-.38,-.24,.069,.081,.069,.081,8,.12);for(let V of[-1,1])r([-.18,0],[-.34,V*.29],[.2,0],.079,.8)}if(c==="thorn"||c==="spike")for(let V=0;V<4;V++){let $=V%2?1:-1;r([-.29+.085*V,0],[-.39+.08*V,$*(.26+.032*V)],[.18,0],.087,.86)}}let C=new st.BufferGeometry;return C.setAttribute("position",new st.Float32BufferAttribute(D,3)),C.setAttribute("uv",new st.Float32BufferAttribute(_,2)),C.computeVertexNormals(),C}let U=t.style==="toon",E=t.style==="stylized",oe=t.style==="natural";N(W(),1,`
    vec3 loc=travel(phase),dir=forward(phase);
    vec3 side=normalize(cross(dir,vec3(.0,.0,1.)));
    vec3 up=cross(side,dir);
    ${d?`
      vec3 launch=${o?"dir":"normalize(vec3(-.69+.14*cos(angle),-.54,.67))"};
      float depart=smoothstep(.001,.27,phase);
      dir=normalize(mix(launch,dir,depart));
      loc+=launch*unit*.61*(1.-depart);
      side=normalize(cross(dir,vec3(.0,.0,1.)));
      up=cross(side,dir);
    `:""}
    float tilt=clock*${w?"13.5":M?"4.2":m?".69":"1.4"}+seq;
    ${d?"tilt=.12*sin(seq+clock*2.9);":""}
    float c=cos(tilt),s=sin(tilt);
    mat3 turn=${w?"mat3(vec3(c,s,0.),vec3(-s,c,0.),vec3(0.,0.,1.))":"mat3(vec3(1.,0.,0.),vec3(0.,c,s),vec3(0.,-s,c))"};
    mat3 basis=mat3(dir,-side,up)*turn;
    float factor=unit*life*(1.+.19*charge)*${U?"1.25":E?"1.12":oe?".86":"1."};
    ${d?"factor*=1.32;":""}
    vec3 local=position;
    ${T&&e===17?"local.yz*=1.46;local.y+=.063*sin(9.*local.x+clock*5.);":""}
    ${U&&!o?"local.xy*=vec2(1.13,1.);":""}
    ${o&&m?`local.x-=${(d?e===12?1.57:e===20?1.44:1.75:T?.75:c==="spear"||c==="lance"?.84:.535).toFixed(3)}*smoothstep(.15,.83,phase);`:""}
    vec3 P=loc+basis*local*factor;
    vLocal=position;vNormal=normalMatrix*basis*normal;
    vec4 mv=modelViewMatrix*vec4(P,1.);
    vEye=-mv.xyz;
    vis=life;
    gl_Position=projectionMatrix*mv;
  `,`
    vec3 V=normalize(vEye);
    vec3 N=normalize(vNormal);
    float facing=abs(dot(N,V));
    float spec=pow(max(0.,dot(N,normalize(vec3(-.25,.36,.91)))),28.);
    float edge=pow(1.-facing,2.);
    vec2 grid=(vLocal.xy+vec2(.4,.51)*vLocal.z)*6.1+variant;
    float light=dot(N,normalize(vec3(-.21,.71,.67)))*.5+.5;
    float ore=${h?"cloud(grid+clock*.31)":"grain(grid)"};
    float grain2=${n?"cloud(grid*5.+ore*1.7)":E?"grain(vec2(grid.x,grid.y*5.))":"grain(grid*3.)"};
    float line=exp(-abs(ore-.51)*34.);
    float intensity=.31+.44*light+.28*edge;
    ${G?`
      float spinNoise=cloud(grid*.69+vec2(1.,.51)*clock+grain2*1.26);
      intensity=.28+.64*spinNoise+.28*line+.31*edge;
      ${M?"intensity=.03+.24*light+.54*line+.28*grain2+.31*edge;":""}
      ${c==="shadow"?"intensity=.084+.81*edge+.23*line;":""}
    `:"intensity=.83*coord.x+.26*light+.33*edge+.23*grain2-.18;"}
    ${U?"intensity=mix(.18,.84,step(.49,light))+.11*step(.81,light);intensity=mix(intensity,.017,step(.79,edge));":""}
    ${E?"intensity=.76*intensity+.37*smoothstep(.35,.76,grain2);":""}
    col=heat(intensity+spec*.36)+c2*(spec*.42+edge*.25);
    ${d?`
      // The planes of the fuller, spine and cutting edge each reflect a
      // different band of a virtual studio sky. Use two-sided face normals
      // since the mirrored sections have opposite winding.
      vec3 n=dot(N,V)<0.?-N:N;
      vec3 R=reflect(-V,n);
      float mat=coord.x;
      float sunBand=pow(max(0.,dot(R,normalize(vec3(-.2,.53,.73)))),17.);
      float stripe=pow(.5+.5*cos(R.y*8.4+R.z*2.7+vLocal.x*1.1),5.);
      float brushed=grain(vec2(vLocal.x*19.,vLocal.y*361.+vLocal.z*46.));
      float sheen=sat(.21+.53*R.y+.27*R.z+.17*stripe+.36*sunBand+.09*brushed);
      float fire=pow(.5+.5*sin(vLocal.x*7.1-clock*6.8+vState.w*3.1),7.);
      float ridge=step(.0,vLocal.y);
      vec3 shade=mix(vec3(.016,.022,.038),vec3(.22,.31,.43),sheen);
      vec3 ivory=mix(vec3(.22,.26,.36),vec3(.81,.89,1.),sheen);
      vec3 yellow=mix(c1,c2,.19);
      vec3 gold=mix(c0*.33,yellow,.29+.57*sheen)+c2*(.22*stripe+.43*sunBand);
      vec3 gem=variant<15.?vec3(.17,.007,.5):variant<25.?vec3(.0,.28,.36):vec3(.59,.006,.052);
      if(mat<1.5)col=shade*.31;
      else if(mat<2.5)col=yellow*(1.16+.86*fire)+c2*.21;
      else if(mat<3.5)col=mix(gold*.66,shade,.43);
      else if(mat<4.5){
        col=mix(shade,ivory,.19+.52*ridge+.19*sheen);
        if(variant>25.)col=mix(shade*.72,col,.29);
        if(variant<15.)col=mix(col,gold,.19);
        col+=vec3(.11,.15,.22)*stripe+c2*sunBand*.38;
      }
      else if(mat<5.5)col=ivory*(.87+.28*(1.-ridge))+c2*(.14+.27*fire);
      else if(mat<6.5)col=gold*1.18;
      else if(mat<7.5)col=mix(c0*.28,gold,.32+.27*stripe);
      else if(mat<8.5)col=gem*(.26+2.42*sheen+1.6*fire)+vec3(.42,.63,1.)*pow(stripe,4.)*.52;
      else if(mat<9.5)col=mix(vec3(.012,.008,.013),c0*.27,brushed);
      else col=gold*.91+c2*(.11+.18*sheen);
      col+=c2*.17*pow(1.-facing,3.);
      ${U?"col=mix(vec3(.045,.018,.006),floor(col*5.+.42)*.2,step(.18,facing));":""}
      ${E?"col*=.73+.54*step(.48,sheen);":""}
    `:""}
    ${T?`
      vec3 nn=faceforward(N,-V,N);
      vec3 reflection=reflect(-V,nn);
      float polish=pow(sat(.5+.5*reflection.y),6.)+.27*pow(sat(.5+.5*reflection.x),4.);
      float fibre=grain(vec2(vLocal.x*4.,vLocal.y*245.+vLocal.z*103.));
      vec3 shaft=mix(c0*.33,vec3(.19,.084,.036),fibre)*(.5+light);
      vec3 steel=mix(vec3(.048,.09,.16),vec3(.76,.87,.94),sat(light*.79+polish));
      steel+=c2*(.22+spec)*coord.x+edge*c1*.7;
      float gold=step(.73,coord.x);
      float feathers=1.-step(-.4,vLocal.x);
      col=mix(shaft,mix(steel,mix(c1,c2,.4)*(.74+light),feathers),step(.29,coord.x));
      col=mix(col,mix(c1,c2,.24+.46*light)*(1.+polish),gold);
      col+=c2*step(.91,coord.x)*(.23+.62*spec);
      ${e===17?"col=mix(c0*.28,c1,.23+edge*.69)+c2*(line+pow(facing,6.)*.92);":""}
    `:""}
    ${oe?"col=mix(col,vec3(dot(col,vec3(.24,.68,.08))),.24)*.73;":""}
  `,5),d&&N(new st.PlaneGeometry(1,1),1,`
      vec3 center=travel(0.);
      float load=(clock-start)/norm-.009*seq;
      float open=smoothstep(.0,.118,load)*(1.-smoothstep(.192,.416,dt));
      float radius=(1.34+.033*sin(clock*4.+seq))*unit*open;
      vec4 mv=modelViewMatrix*vec4(center,1.);
      mv.xy+=position.xy*2.*radius*length(modelViewMatrix[0].xyz);
      vis=open;
      gl_Position=projectionMatrix*mv;
    `,`
      float a=atan(p.y,p.x+.0001);
      float u=a/tau+.5;
      float s0=clock*1.31+vState.w*7.;
      vec2 m=vec2(cos(a+s0),sin(a+s0));
      float vort=cloud(m*4.+d*4.5+s0*.72);
      float volume=cloud(m*9.1+s0*1.62+vort*1.47+d*14.);
      float edge=d-.69+.042*(vort-.51);
      float field=1.-smoothstep(.54,.727,d);
      float rim=exp(-abs(edge)*93.);
      float flare=exp(-abs(edge)*13.);
      float rail=exp(-abs(d-.56)*145.)+exp(-abs(d-.77)*162.);
      float ticks=step(.84,fract(u*84.+s0*.74))*smoothstep(.57,.61,d)*(1.-smoothstep(.64,.67,d));
      float tooth=abs(fract(u*12.+s0*.13)-.5);
      float diamond=exp(-abs(.26*tooth+abs(d-.766)-.069)*133.);
      float swirl=exp(-abs(volume-.53)*18.)*field*smoothstep(.29,.64,d);
      float glyph=ticks*.34+rail*.45+.69*diamond;
      float heat0=rim+flare*vort*.87+glyph+swirl*.38;
      col=mix(vec3(.011,.003,.001),c0*.27,volume)+heat(.14+heat0)*heat0;
      alpha=sat(.87*field+flare*.55+glyph+.86*rim);
      ${U?`
        float rays=abs(fract(u*8.+s0*.16)-.5);
        float prism=step(abs(d-.83+.33*rays),.041);
        float edgeInk=step(abs(d-.57),.048);
        alpha=step(d,.612)+prism;
        col=heat(.068+prism*.76+edgeInk*.72+.11*step(.25,fract(6.*d+s0)));
      `:E?`
        float brush=grain(vec2(u*19.,d*48.+s0))*.59+vort*.41;
        float sweep=step(abs(d-.64),.034+.18*brush);
        alpha=.74*field+.83*sweep;
        col=heat(.18+.19*vort+sweep*(.29+brush*.59));
      `:oe?`
        alpha=sat(.21*field+.71*flare+.42*swirl);
        col=heat(.21+.21*vort+.36*swirl+.47*flare);
      `:""}
    `,1);let X=U||oe?2:E?4:Math.max(3,Math.round(4*A));N(new st.PlaneGeometry(1,1,t.lod>=2?28:h?86:46,1),X,`
    float knot=uv.x;
    float previous=(dt-.184)/.515-knot*${U?".43":oe?".34":E?".632":".52"};
    float z=progress(previous);
    vec3 loc=travel(z),dir=forward(z);
    ${T?"loc-=dir*unit*(.42+.96*smoothstep(.15,.83,z))*(1.-smoothstep(.62,.724,dt));":""}
    float rad=order0>0.?(.14+.09*hash(order0+seq)):.0;
    float theta=tau*order0/${X}.+clock*5.+knot*10.+variant;
    float reach=sin(knot*3.141592);
    vec3 offs=vec3(.04*sin(theta*1.23),cos(theta),sin(theta));
    if(variant==17.){
      float branch=mod(order0,2.)*2.-1.;
      float fracture=hash(floor(knot*27.)+floor(clock*19.)+seq)-.5;
      loc.yz+=vec2(branch,.66*cos(theta))*reach*(.32+.22*fracture);
    }else if(variant==26.||variant==14.){
      loc.y-=reach*(.47+.28*sin(theta+seq));
      loc.z+=reach*sin(theta*.51)*.39;
    }else if(variant==12.||variant==20.||variant==29.){
      loc.yz+=unit*reach*offs.yz*(.22+.12*sin(21.*knot+seed));
    }else if(variant==0.||variant==1.){
      loc.y+=reach*(.14+.26*hash(floor(19.*knot)+seq+order0));
    }
    loc+=rad*unit*reach*offs*(.93+.26*chaos*sin(knot*14.-clock*4.));
    loc.xz+=wind*.068*knot*knot;
    loc.y+=knot*knot*.33*chaos*sin(4.5*clock+seq);
    ${v?"loc+=reach*(hash(floor(knot*33.)+seq+floor(clock*13.))-.5)*vec3(.14,.29,.2);":""}
    vec4 mv=modelViewMatrix*vec4(loc,1.);
    vec2 side=(modelViewMatrix*vec4(dir,.0)).yx*vec2(-1.,1.);
    side/=max(.001,length(side));
    float size=unit*(order0<.5?${m?".172":".331"}:.061)*(1.-knot*.93);
    ${T?"size*=.66;":""}
    if(variant==17.)size*=1.68;
    if(variant==0.||variant==1.)size*=2.38*(.81+.38*sin(theta));
    if(variant==14.||variant==26.)size*=1.8;
    ${d?"size*=1.55;":""}
    ${E?"size*=1.53;":U?"size*=1.32;":oe?"size*=.76;":""}
    mv.xy+=side*(uv.y*2.-1.)*size*length(modelViewMatrix[0].xyz);
    vis=smoothstep(-.02,.054,previous)*(1.-smoothstep(.95,1.05,previous))
      *(1.-smoothstep(.684,.91,dt))*(1.-smoothstep(.33,1.,knot));
    ${T?"vis*=.63;":""}
    vState.w=order0;
    gl_Position=projectionMatrix*mv;
  `,`
    float f=coord.x;
    float q=abs(p.y);
    float flame=exp(-q*6.);
    ${n?`
      float scroll=cloud(vec2(f*6.41-clock*3.7,p.y*2.7+variant));
      float eddy=cloud(vec2(f*12.7-clock*4.1,p.y*6.3+scroll*2.21*chaos));
      float dist=abs(p.y+.48*(scroll-.5)*chaos);
      float tip=exp(-dist*26.);
      float trail=exp(-dist*(3.+1.86*f));
      float incandescence=smoothstep(.21,.76,eddy)*(1.-smoothstep(.11,.96,q));
      float vein=exp(-abs(eddy-.53)*24.)*trail;
      float core=.53*trail+.42*vein+.39*tip+.51*incandescence;
      col=heat(core+.21+tip*.61);
      alpha=(core+.19*trail+tip*.69)*(.88+.21*scroll);
      if(vState.w>.5)alpha*=.61;
      if(variant==17.){
        float prong=exp(-19.*abs(dist-.31));
        col=mix(c1,c2,sat(prong+tip));alpha=(prong*.94+tip+trail*.22)*(.63+.77*scroll);
      }else if(variant==14.||variant==26.){
        col=mix(c0*.22,c1,smoothstep(.12,.87,dist));
        col+=c2*exp(-abs(dist-.58)*19.);
        alpha=(1.-smoothstep(.48,.97,dist))*smoothstep(.12,.56,eddy);
      }else if(variant==0.||variant==1.){
        col=mix(c0*.38,c1*1.32,scroll)+c2*pow(max(0.,eddy),4.);
        alpha*=.4+1.3*smoothstep(.29,.64,eddy);
      }
    `:E?`
      float plumes=grain(vec2(f*6.6-clock*2.21,p.y*18.+variant));
      float brush=abs(p.y+(grain(vec2(f*6.-clock,p.y*.31))-.5)*.49);
      float dry=step(brush,.53+.4*plumes);
      float hot=smoothstep(.32,.68,plumes)*dry;
      col=heat(.23+.61*hot+.39*flame+.25*coord.y);
      alpha=dry*(.23+.6*plumes)+flame*.16;
    `:U?`
      float line=step(q,.74);
      col=heat(.21+.41*step(q,.49)+.39*step(q,.16));
      alpha=line;
    `:`
      float s=cloud(vec2(f*7.-clock,p.y*2.4));
      alpha=pow(max(0.,1.-q),1.41)*s*.86;
      col=heat(.46+flame*.31+.21*s);
    `}
  `,3),N(new st.PlaneGeometry(1,1),3,`
    vec3 pos=travel(order0<.5?0.:order0<1.5?phase:1.);
    float radius=order0<.5?.71+charge:order0<1.5?.86:1.04+impact*1.95;
    radius*=unit*${oe?".71":U?".64":"1."};
    vis=order0<.5?charge:order0<1.5?life*.71:step(.699,dt)*pow(1.-impact,2.1);
    ${o?"if(endData.w>.5&&order0>1.5)vis=0.;":""}
    vec4 mv=modelViewMatrix*vec4(pos,1.);
    mv.xy+=position.xy*2.*radius*length(modelViewMatrix[0].xyz);
    ${l?"if(order0>1.5)vis*=.54;":""}
    vState.x=order0;
    gl_Position=projectionMatrix*mv;
  `,`
    float halo=pow(max(.0,1.-d),3.);
    float rim=exp(-abs(d-.56)*135.);
    float flare=exp(-abs(p.y)*93.-abs(p.x)*4.);
    float spark=exp(-abs(p.x)*94.-abs(p.y)*7.);
    float pulse=exp(-d*11.);
    float contact=step(1.5,vState.x);
    float castPulse=1.-step(.5,vState.x);
    ${U?`
      float flash=step(abs(p.x*p.y)*12.+d,.65);
      alpha=.17*halo+flash*.72+step(abs(d-.55),.026)*(contact+castPulse);
      col=heat(.87);
    `:`
      float a=atan(p.y,p.x+.00001);
      float rays=pow(grain(vec2(67.*sin(a),71.*cos(a))),5.)*contact*halo;
      float seal=rim*(.57+.39*sin(a*29.+clock*8.))*castPulse;
      alpha=(pulse*.89+halo*.37+seal*.62+rays+(.51*flare+.19*spark)*(castPulse+contact))*(1.-smoothstep(.86,1.,d));
      col=heat(.47+pulse*.78+.31*flare+.48*seal+.15*halo);
    `}
  `,4,!U),N(new st.PlaneGeometry(1,1),1,`
    vec3 center=travel(1.);
    float rad=unit*(.06+sqrt(impact)*1.61);
    vec4 mv=modelViewMatrix*vec4(center,1.);
    if(${o?"false":"formation>2.5&&formation<3.5||formation>.5&&formation<1.5"}){
      center.y=.088;
      center.xz+=position.xy*rad*2.;
      mv=modelViewMatrix*vec4(center,1.);
    }else{
      mv.xy+=position.xy*rad*2.*length(modelViewMatrix[0].xyz);
    }
    vis=smoothstep(.0,.08,impact)*(1.-smoothstep(.28,1.,impact));
    ${l?"vis*=.25;":""}
    gl_Position=projectionMatrix*mv;
  `,`
    float grain1=${h?"cloud(p*7.+variant+clock*.7)":"grain(p*6.+clock)"};
    float off=abs(d-.77+(grain1-.5)*${U?".012":".187"});
    float light=exp(-off*29.);
    col=heat(.29+.81*light+.31*grain1);
    alpha=${U?"step(off,.04)":"(.62*light+smoothstep(.39,.73,grain1)*.34)*(1.-smoothstep(.71,.95,d))"};
  `,4);let R=Math.max(12,Math.round((n?126:E?64:oe?76:32)*A*Math.min(1,13/a.length)));N(new st.PlaneGeometry(1,1),R,`
    float k=seq*211.+order0;
    float a=hash(k+17.);
    float b=hash(k+7.);
    float c=hash(k+2.);
    float d=hash(k+47.);
    float yaw=tau*a;
    vec3 axis=normalize(vec3(cos(yaw),2.*b-1.,sin(yaw)));
    vec3 source;
    vec3 velocity;
    float size=.028+.044*pow(c,2.);
    if(order0<${(R*.36).toFixed(2)}){
      float f=impact;
      velocity=axis*(.84+2.35*d);
      velocity.y+=.91;
      source=travel(1.)+unit*f*velocity;
      source.y-=unit*f*f*.98;
      source.xz+=.057*f*f*wind;
      vis=step(.699,dt)*(1.-smoothstep(.0,.97,f));
      ${o?"if(endData.w>.5)vis=0.;":""}
      size*=1.33;
    }else if(order0<${(R*.5).toFixed(2)}){
      float f=sat((.227-dt)*4.);
      source=travel(0.)+unit*axis*f*(.4+1.23*d);
      velocity=-axis;
      vis=charge;
    }else{
      float trailAge=(.061+.43*a);
      float past=(dt-.184)/.515-trailAge;
      float prior=progress(past);
      source=travel(prior);
      velocity=source-travel(prior+.01);
      velocity=normalize(velocity+axis*.02);
      source+=unit*axis*(.09+trailAge*(.42+.7*d));
      source.xz+=.18*wind*trailAge;
      source.y+=trailAge*(1.27*d-.36);
      vis=smoothstep(-.025,.068,past)*(1.-smoothstep(.95,1.07,past))*(1.-smoothstep(.67,.92,dt));
      vis*=1.-trailAge*1.48;
    }
    vec4 mv=modelViewMatrix*vec4(source,1.);
    vec2 heading=(modelViewMatrix*vec4(velocity,0.)).xy;
    heading/=max(.01,length(heading));
    vec2 side=vec2(-heading.y,heading.x);
    float elongate=${U?"1.":E?"1.25+d*2.3":"1.+d*d*3.61"};
    mv.xy+=(position.x*side+position.y*heading*elongate)*size*unit*length(modelViewMatrix[0].xyz)*${U?"1.63":"1."};
    vState.x=c;
    gl_Position=projectionMatrix*mv;
  `,`
    float core=${U?"step(abs(p.x)+abs(p.y),.82)":"exp(-4.51*p.x*p.x-3.1*p.y*p.y)"};
    alpha=core*1.19;
    col=heat(.51+.36*vState.x+.5*core);
  `,7,!U),Cn(N,t,{guard:l,gates:d});let Z=["fan","line","helix","rain","swarm","orbit"];return(D,_=0,B=0)=>{let i=Math.max(1,Math.min(eo,Math.round(t.count||1))),r=Math.max(.16,t.duration||3),C=Math.min(.25,Math.max(0,t.interval||0));p?.(D),u.number.value=i,u.gap.value=C,u.clock.value=D,u.duration.value=r,u.formation.value=Math.max(0,Z.indexOf(t.pattern)),u.wind.value.set(_,B);for(let[g,Y]of ae)g.visible=D>=0&&D<r&&(!g.userData.afterContact||D>=a[0].hit),g.geometry.instanceCount=i*Y}}import*as Ut from"three";function Ln(s,t){let e=Number.isInteger(t.variant)?t.variant:t.id-1301,a=Math.floor(e/8),o=e%8,l=(...r)=>r.includes(a),f=t.loop??a<17,p=Math.max(.2,t.duration||4),c=t.style==="cinematic",d=t.quality==="eco",n=l(1,2,5,6,7,8,9,18),h=l(8,9,18),w=l(14,15,17,19,22,24),G=l(10,12,13,14,16),M=a===22?[.9,.65,.82,.79,1.23,.86,.92,1.08][o]:[.67,.88,1,.86,1.15,1,1.16,1.21][o],v=a===22?[1,1.39,.76,.71,.85,1.21,1.07,.88][o]:[.73,.95,1.1,.94,.62,1.26,1.42,1.37][o],T=r=>Number(r).toFixed(4),m=o===3&&!l(22),A=a===0?1.08:a===3?.73:0,S=a===0?.241:a===3?.327:0,k=l(1)?1.55:l(2)?.87:l(6)?2.84:l(5)?.93:l(7,18)?.68:1.04,u=l(1,2)?.72:l(5,6,9)?1.94:.43,x=d?.68:1,b=[1,.8,.58,.41][t.lod]??1,F=Math.min(2.4,Math.max(.15,t.density??1)),z=((t.seed??t.id)^Math.imul(e+99,90256807))>>>0,O=()=>(z=Math.imul(1664525,z)+1013904223>>>0)/4294967296,ie=ga(O),ae=r=>({value:r}),[N,W,U]=t.colors.map(r=>ae(new Ut.Color(r))),E={chroma:N,diffuse:W,pale:U,noiseMap:ae(ie),time:ae(0),phase:ae(0),gust:ae(new Ut.Vector2),sizeFactor:ae(M),speedFactor:ae(v),turb:ae(t.turbulence??1),mode:ae(o),style:ae(c?0:t.style==="natural"?.24:t.style==="toon"?1:.58),heat:ae(n?1:0),magma:ae(h?1:0),ramp:ae(0),pivot:ae(O()*5.82),substance:ae(a)},oe=`
    uniform vec3 chroma,diffuse,pale;
    uniform vec2 gust;
    uniform float time,phase,sizeFactor,speedFactor,turb,mode,style,heat,magma,ramp,pivot,substance;
    varying vec4 flow,props;
    varying vec2 uv0;
    const float tau=6.28318530718;
    float sat(float x){return clamp(x,0.,1.);}
    vec2 polar(float a){return vec2(cos(a),sin(a));}
    mat2 rotate2(float a){vec2 s=polar(a);return mat2(s.x,s.y,-s.y,s.x);}
    float pulse(float u){return (.79+.13*cos(u*9.4)+.04*sin(u*22.3)+.09*sin(u*4.74));}
    vec3 temp(float z){
      vec3 deep=mix(vec3(.33,.018,.002),chroma,magma);
      vec3 mid=mix(vec3(1.,.153,.019),diffuse,magma);
      vec3 tip=mix(vec3(1.,.68,.22),pale,magma);
      vec3 e=mix(deep,mid,smoothstep(.04,.66,z));
      return mix(e,tip,smoothstep(.58,1.07,z))*(.44+3.46*z*z);
    }
  `,X=`
    uniform sampler2D noiseMap;
    float sampleField(vec3 p){
      vec3 i=floor(p),u=fract(p);
      u=u*u*(3.-2.*u);
      vec2 n=texture2D(noiseMap,(i.xy+u.xy+i.z*vec2(37.,17.)+.5)/256.).rg;
      return mix(n.x,n.y,u.z);
    }
    const mat3 twist=mat3(.00,.8,.60,-.8,.36,-.48,-.60,-.48,.64);
    float field(vec3 p){
      float a=sampleField(p)*.49;
      p=twist*p*2.07+41.1;
      a+=sampleField(p)*.262;
      p=twist*p*2.03+12.21;
      a+=sampleField(p)*.14;
      p=twist*p*2.08+7.82;
      a+=sampleField(p)*.072;
      p=twist*p*2.04+16.8;
      return a+sampleField(p)*.036;
    }
  `;function R(r,C,g,Y,j,{segments:P=1,add:V=!1,volume:$=!0,solid:q=!1}={}){let L=q?Math.max(14,Math.round(b*36)):1,le=new Ut.InstancedBufferGeometry().copy(new Ut.PlaneGeometry(2,2,L,P)),ee=Math.max(1,Math.round(C));le.instanceCount=ee;let ne=new Float32Array(ee*4),ue=new Float32Array(ee*4);for(let I=0;I<ee;I++)ne.set([O(),O(),O(),O()],I*4),ue.set([O(),O(),(I+.5)/ee,I],I*4);le.setAttribute("jitter",new Ut.InstancedBufferAttribute(ne,4)),le.setAttribute("samples",new Ut.InstancedBufferAttribute(ue,4));let fe=new Ut.ShaderMaterial({uniforms:E,transparent:!q,depthWrite:q,side:Ut.DoubleSide,forceSinglePass:!0,blending:V?Ut.AdditiveBlending:Ut.NormalBlending,vertexShader:oe+`
        attribute vec4 jitter,samples;
        void main(){
          float t=time,age=phase,a=jitter.x,b=jitter.y,c=jitter.z,d=jitter.w;
          float e=samples.x,f=samples.y,i=samples.z,j=samples.w;
          float angle=tau*fract(j*.381966+f*.08+pivot);
          float source=mode==3.&&substance!=22.?mix(-1.,1.,step(.5,mod(j,2.))):0.;
          float src=source*(substance==4.?.36:.78);
          float rate=speedFactor;
          float swirl=(mode==1.?2.62:mode==7.?1.73:1.)*turb;
          float op=mode==0.?.72:mode==4.?1.32:1.;
          float spread=sizeFactor;
          vec2 wind=gust*(mode==5.?2.15:mode==7.?1.52:1.);
          float rad=.5;
          vec3 pos=vec3(0.);
          vec2 bill=vec2(0.);
          float zoom=length(modelViewMatrix[0].xyz);
          props=jitter;uv0=position.xy;flow=vec4(0.);
          ${Y}
          vec4 mv=modelViewMatrix*vec4(pos,1.);
          mv.xy+=bill*zoom;
          gl_Position=projectionMatrix*mv;
        }`,fragmentShader:oe+($?X:"")+`
        void main(){
          vec2 q=uv0;
          float t=time,s=flow.z,u=flow.y;
          float alpha=0.;
          vec3 col=vec3(0.);
          ${j}
          alpha=sat(alpha*flow.x*ramp);
          if(alpha<.001)discard;
          if(style>.35){
            float steps=style>.92?4.:9.;
            col=mix(col,floor(col*steps+.45)/steps,style*.84);
            alpha=mix(alpha,floor(alpha*steps+.5)/steps,style*smoothstep(.08,.27,alpha));
          }
          gl_FragColor=vec4(max(vec3(.0),col),alpha);
          #include <colorspace_fragment>
        }`}),y=new Ut.Mesh(le,fe);y.frustumCulled=!1,y.renderOrder=g,y.name="Transport \xB7 "+r,s.add(y)}if(A>0){let r=Math.max(24,Math.round(b*64));R("wylot",m?2:1,1,`
      float theta=uv.y*tau;
      float h=uv.x;
      float sq=min(h/.75,1.);
      float lip=smoothstep(.78,.89,sq)+.46*(1.-smoothstep(.0,.053,abs(sq-.19)));
      float roll=sat((h-.75)*7.);
      float inside=smoothstep(.82,.92,h);
      float taper=1.-sq*.17+.21*lip-.195*roll;
      float radius=${T(S)}*taper;
      float height=sq*${T(A)}+.033*sin(roll*3.141593)-max(0.,h-.895)*2.8;
      pos=vec3(src+radius*cos(theta),height,radius*sin(theta));
      flow=vec4(1.,sq,theta,lip);
      props.x=inside;
      props.y=roll;
    `,`
      float grit=field(vec3(cos(s)*7.,u*2.7,sin(s)*7.));
      vec3 side=vec3(cos(s),.08,sin(s));
      float l=sat(dot(side,normalize(vec3(-.6,.4,.7))));
      float rivet=exp(-abs(fract(s*1.91)-.5)*15.-abs(u-.79)*48.);
      float rail=1.-smoothstep(.02,.037,abs(u-.802));
      float trim=smoothstep(.13,.41,flow.w);
      float stain=smoothstep(.91,1.,u)+.62*smoothstep(.62,1.,grit);
      vec3 steel=mix(vec3(.032,.039,.046),vec3(.225,.135,.062),grit*.6);
      col=steel*(.32+l*.76+.74*trim)*(1.-.52*stain);
      col+=vec3(.075,.085,.09)*pow(l,9.)*trim;
      col*=1.-.56*rail;col+=vec3(.26,.205,.152)*rivet;
      col+=vec3(.24,.18,.12)*sin(3.141593*props.y)*(.24+.76*l);
      col*=1.-.87*props.x;
      float opening=smoothstep(.81,1.,u)*props.x;
      col+=vec3(.69,.17,.036)*opening*pulse(t)*(.33+.38*grit);
      col+=vec3(.18,.19,.21)*pow(l,19.)*(.13+.47*trim);
      alpha=1.;
    `,{segments:r,solid:!0})}if(n||l(4,11,15,19,21,22,23)){let r=l(4)?.16:l(22)?.52:l(5,6,9,19,18)?2.63:1.55;R("ground",m?2:1,2,`
      float progress=${f?"1.":"1.-exp(-phase*18.)"};
      pos=vec3(src,.024,.0)+vec3(position.x,0.,position.y)*${T(r)}*spread*progress;
      flow=vec4(1.,progress,pivot,0.);
    `,`
      if(dot(q,q)>1.)discard;
      vec3 p=vec3(q*6.92,s);
      float f=field(p);
      float r=length(q)+.45*(f-.53);
      float m=sampleField(p*1.65+f*.42);
      float cut=pow(sat(1.-abs(m*2.-1.)),15.);
      float coal=pow(f,2.1)*(.72+cut*1.64);
      float activity=.45+.46*sampleField(p*.91+t*.73);
      float scorch=heat*(.15+.93*magma+.45*step(1.5,substance));
      float emberFlux=sat(1.-r*.82)*activity*coal*scorch;
      col=vec3(.024,.018,.014)*f+temp(emberFlux)*emberFlux;
      ${l(9)?"col+=temp(.57+.43*cut)*cut*activity;":""}
      alpha=(1.-smoothstep(.19,.89,r))*(.49+.44*heat);
      ${l(4)?"alpha=.8*(1.-smoothstep(.35,.91,r));col=temp(.65+.2*m);":""}
    `)}let Z=[`pos.y=${T(A)}-.037+4.94*u;
      pos.xz=polar(angle)*(.03+.2*u)*e;
      pos.xz+=wind*(.11*u+.92*u*u);
      rad=(.33+u*1.32)*(.88+.23*f);
      fade=(1.-smoothstep(.56,1.,u));`,`pos.y=.39+4.15*u;
      pos.xz=polar(angle)*(.16+.27*u)*b+wind*u*u*.62;
      rad=.39+.87*u;
      fade*=.89;`,`float beat=.68+.32*cos((t-u*3.)*5.61);
      pos.y=.25+u*(3.52+.22*beat);
      pos.xz=polar(angle)*(.12+c*.64)*(.55+u)+wind*u*u*.71;
      rad=(.36+1.02*u)*(.61+.54*beat);
      fade*=.87*beat;`,`float box=floor(i*7.);
      u=fract(box/7.+t*.256*rate)+.018*(d-.5);
      fade*=smoothstep(.0,.036,u)*(1.-smoothstep(.54,.97,u));
      pos.y=${T(A)}+3.46*u+.21*e;
      pos.xz=polar(angle)*u*.42+wind*.21*u;
      pos.x-=u*3.47;
      rad=.32+.91*u;
      spin+=u*2.42;`,`pos.y=.058+u*4.86;
      pos.xz=polar(2.12*t-11.2*u)*u*.34*swirl+wind*u*u*.51;
      pos.xz+=.033*polar(angle);
      rad=.087+.61*u*u;
      stretch=vec2(.73,1.52);
      fade*=.71;`,`float pocket=floor(e*4.);
      pos.y=.16+4.36*u;
      pos.xz=vec2(pocket-1.44,.32*cos(pocket*7.))+wind*(.85*u*u+.14*u);
      pos.xz+=polar(angle)*.35*c;
      rad=.55+1.31*u;`,`pos.y=.42+5.25*u;
      pos.xz=vec2(4.28*(e-.5),cos(e*6.41)*.37)+wind*(.21*u+.53*u*u);
      rad=.68+1.47*u;
      spin+=u*1.6;`,`float head=smoothstep(.48,.84,u);
      pos.y=.28+4.76*(1.-pow(1.-u,1.57));
      pos.xz=polar(angle)*(.13+.44*u+1.66*head)*(.31+d);
      pos.xz+=wind*(.22*u+.38*u*u);
      rad=.69+u*.88+head*.74;
      stretch=vec2(1.+.39*head,1.-.24*head);
      fade*=1.24;`,`pos.y=.27+4.56*u;
      pos.xz=polar(angle)*(.24+.87*u)+wind*.64*u*u;
      rad=.54+u*1.23;
      fade*=.87;`,`pos.y=.065+2.68*u;
      pos.xz=polar(angle)*(.31+1.62*e)+wind*u*u*.63;
      rad=.34+.72*u;
      fade*=.67;`,`pos=vec3(8.*(e-.5),.37+3.93*c,(d-.5)*5.31);
      pos.xz+=wind*(u-.5)*1.3;
      stretch=vec2(1.61,.91);
      rad=1.28+u*.88;
      fade*=.39;`,`pos.y=.14+1.82*u*u;
      pos.xz=vec2(.47*cos(angle),1.2*(c-.5))+wind*(.66*u+.81*u*u);
      rad=.4+.89*u;
      stretch=vec2(1.43,.67);`,`pos=vec3(7.7*(d-.5),.22+.42*b+u*.21,6.12*(c-.5));
      pos.xz+=wind*(u-.5)*1.78;
      rad=1.47+u*1.11;
      stretch=vec2(1.68,.47);
      fade*=.56;`,`pos=vec3(7.1*(c-.5),.24+2.48*d,5.63*(f-.5));
      pos.xz+=wind*(u-.5)*2.12;
      rad=1.77+u*1.28;
      stretch=vec2(1.44,.92);
      fade*=.57;`,`pos=vec3((e-.5)*5.91,.12+pow(c,2.)*3.64,(d-.5)*5.94);
      pos.xz+=wind*(u-.5)*1.74;
      pos.x+=4.*(u-.5);
      rad=.79+u*1.45;
      stretch=vec2(1.91,.66);
      spin*=.35;`,`float helix=angle+u*7.94+t*3.21*rate;
      pos.y=4.79*u;
      pos.xz=polar(helix)*(.24+.79*u+.44*exp(-u*17.));
      pos.xz+=wind*.31*u*u;
      rad=.49+.47*u;
      spin+=u*6.;`,`pos=vec3((b-.5)*7.55,.14+pow(d,3.)*2.96,5.91*(f-.5));
      pos.xz+=wind*(u-.5)*1.81;
      pos.x+=(u-.5)*4.81;
      rad=.58+1.17*u;
      stretch=vec2(2.2,.53);
      fade*=.69;`,`pos.xz=vec2((d-.5)*4.13,(e-.5)*.81)+polar(angle)*reach*(1.+c);
      pos.y=2.61*(1.-step(.4,e))*max(0.,1.-u*3.86)+.13+reach*.67+u*f;
      rad=.28+reach*(.91+.76*b);
      stretch=vec2(1.21,.91);`,`float head=smoothstep(.11,.51,u);
      pos.y=.23+4.74*reach+.61*u;
      if(e<.46){pos.y*=.036+2.01*e;head*=e*1.36;}
      pos.xz=polar(angle)*reach*(.23+head*(.49+1.68*b));
      pos.xz+=wind*u*u*.47;
      rad=.49+1.28*reach+.66*head;
      stretch=vec2(1.+.48*head,1.);
      fade*=1.34;`,`pos.xz=polar(angle)*reach*(2.76+1.14*b);
      pos.y=.06+u*(.74+.78*c);
      rad=.24+.97*reach;
      stretch=vec2(1.13,.69);`,`pos.xz=vec2((b-.5)*4.82,-2.62+u*6.97)+polar(angle)*reach*.84;
      pos.y=.18+e*1.58*(1.-u);
      rad=.62+reach*1.27;
      stretch=vec2(1.29,.89);
      spin+=u*3.91;`,`pos.xz=polar(angle)*reach*(.53+d*2.91);
      pos.y=.42+reach*(.48+2.71*c)+u*.8;
      rad=.32+reach*1.21;`,`pos.xz=polar(angle)*reach*(.46+.76*d);
      pos.x-=.76*reach;
      pos.y=.048+u*(.21+.53*c);
      rad=.108+.61*reach;
      stretch=vec2(1.22,.69);`,`pos.xz=polar(angle)*reach*(.15+1.01*e);
      pos.y=.17+reach*4.58*c+u*1.09;
      rad=.23+reach*.94;
      stretch=vec2(.89,1.33);`,`pos.xz=vec2(-2.61+5.2*u,(e-.5)*2.43);
      pos.y=.27+2.57*(1.-u)*(1.-u)+.56*d;
      rad=.51+.81*reach;
      spin+=u*3.31;`],D=[34,24,24,38,47,30,31,34,23,18,14,24,17,14,18,39,19,27,29,25,24,21,19,27,23][a],_=[.92,.66,.72,.95,.77,1.1,1.03,1.16,.71,.64,.34,.65,.56,.63,.74,.72,.58,.87,1.24,.79,1.04,.87,.94,.86,.81][a],B=Math.round(D*Math.sqrt(F)*x*(m?1.38:1)*(o===7?1.18:1)),i=f?`
    float u=fract(i+t*rate*${T(a===4?.168:G?.13:l(2,8,15)?.286:.211)});
    float fade=smoothstep(.0,.049,u)*(1.-smoothstep(.56,1.,u));
    if(mode==2.)fade*=.42+.71*smoothstep(-.28,.34,cos(u*28.-t*6.));
    float reach=u;
  `:`
    float start=(.012+.103*a)+(mode==2.&&b>.53?.33:0.);
    float u=sat((age-start)/(1.-start));
    float fade=smoothstep(.0,.049,u)*(1.-smoothstep(.41,1.,u));
    float reach=1.-exp(-u*7.*rate);
  `;if(R("plumes",B,5,`
    ${i}
    vec2 stretch=vec2(1.);
    float spin=(d-.51)*2.9*u*swirl;
    ${Z[a]}
    ${f?"":"pos.xz+=wind*u*u*.55;"}
    pos.x+=src;
    float eddy=.18+sizeFactor*.088;
    pos.xz+=polar(angle+u*8.-time*.33)*eddy*u*swirl;
    if(mode==1.)pos.xz+=polar(t*1.9-10.*u)*u*.91*swirl;
    if(mode==3.)pos.y+=.21*source*u;
    if(mode==4.){pos.y*=.71;stretch.x*=1.36;stretch.y*=.87;}
    if(mode==6.)pos.y*=1.17;
    if(mode==7.)pos.xz+=polar(t*3.1+u*11.)*swirl*u*.44;
    if(style>.34&&style<.9){
      stretch*=vec2(.81,1.41);
      spin+=.46*sin(u*6.-t);
      pos.xz+=polar(7.64*u-t*2.)*u*.42;
    }
    if(style>.92){spin=0.;stretch=mix(stretch,vec2(1.),.53);}
    rad*=spread*(.88+.23*f);
    pos.y=max(.023,pos.y);
    bill=position.xy*stretch*rad;
    flow=vec4(fade*op,u,c*31.+f*17.,spin);
    props=vec4(a,pos.y,rad*stretch.y,b);
  `,`
    float d=dot(q,q);
    if(flow.x<.002||d>1.)discard;
    vec2 z=rotate2(flow.w)*q;
    float y=props.y+q.y*props.z;
    vec3 p=vec3(z*2.17,s+t*.36);p.y-=t*.51;
    vec3 curl=vec3(sampleField(p*.76),sampleField(p*.89+17.),sampleField(p*.77+9.))-.5;
    p+=curl*(.79+.72*turb);
    float n=field(p*1.38);
    float l=length(z+.31*curl.xy);
    float f=.62-l+(n-.48)*.87+curl.z*.19;
    ${b>.6?`
    float fray=sampleField(p*8.46+curl*2.7+t*.18);
    f+=(fray-.5)*.136;
    `:"float fray=n;"}
    float extinction=smoothstep(-.19,.47,f)*(1.-smoothstep(.71,.99,sqrt(d)));
    vec3 normal=normalize(vec3(q+curl.xy*.58,sqrt(max(.0,1.-d))));
    ${b>.75&&!d?`
    // Use the light-facing optical thickness across three neighbouring
    // slabs. The shell catches light at the top and shades its own lee side.
    vec3 light=vec3(-.57,.79,.19);
    vec3 litPoint=p*1.38+curl*.28;
    float first=sampleField(litPoint+light*.43);
    float second=sampleField(litPoint+light*1.17);
    float deepShadow=(first*.64+second*.36)-n;
    float shadow=exp(-max(.0,deepShadow+.17)*2.87);
    float gradientLight=clamp(2.1*(n-first)+.93*(first-second),-.62,.52);
    normal=normalize(normal+light*gradientLight);
    extinction*=.76+.24*shadow+.16*fray;
    `:"float shadow=.71;"}
    vec2 gradient=clamp(vec2(dFdx(n),dFdy(n))*min(29.,.28/max(.002,fwidth(q.x))),-.64,.64);
    float sun=sat(.49+dot(normal,vec3(-.52,.62,-.126))+dot(gradient,vec2(.21,-.37))-.21*extinction);
    float rim=1.-abs(normal.z);
    if(style>.34&&style<.9){
      float stroke=.62-length(z+vec2(.29*sin(z.y*4.+s),.0))+.38*(n-.5);
      extinction=smoothstep(-.046,.14,stroke)*(.66+.33*n);
      sun=mix(sun,smoothstep(.28,.65,sun),.72);
    }
    if(style>.92){
      float detail=.062*sin(atan(q.y,q.x)*5.+s);
      l=length(z)+detail*.54;
      float edgeWidth=max(.006,.68*fwidth(l));
      extinction=1.-smoothstep(.685-edgeWidth,.685+edgeWidth,l);
      sun=.19+.56*step(.23,-q.x+q.y+.12*n)+.18*step(.25,q.y);
      rim=step(.61,l);
    }
    vec3 ash=mix(chroma,diffuse,.28+.36*n);
    vec3 base=mix(ash,vec3(.035,.025,.021),heat*(.48+.38*magma));
    col=base*(.21+.72*sun+.42*shadow)+pale*.127*(rim*.72+sun*sun+.13);
    if(style<.34){
      vec3 sky=mix(vec3(.39,.54,.73),pale,.59);
      col+=sky*(.03+.086*sun)*(.17+.86*shadow);
      float penumbra=(1.-sun)*extinction;
      col*=1.-.27*penumbra;
      col+=pale*sun*sun*(.14+.15*rim)*shadow;
    }
    // Forward scattering is strongest through the thinner sunlit fringe.
    float fringe=smoothstep(.09,.47,extinction)*(1.-smoothstep(.57,.98,extinction));
    col+=pale*fringe*sun*sun*(.048+.12*fray);
    col*=.93+.13*fray;
    col+=mix(diffuse,vec3(.96,.24,.046),heat)*heat*(.11+.42*sun)*exp(-max(.0,y)*.84)*pulse(t);
    ${l(18)?"col+=temp(.52+n*.34)*exp(-u*9.68)*(.56+.58*sun);":""}
    ${l(3,12,16,20,23)?"col+=diffuse*(.15+.34*sun);":""}
    if(style>.92)col=mix(col,chroma*.37,rim);
    if(style>.05&&style<.34)col=mix(col,vec3(dot(col,vec3(.26,.64,.10))),.34);
    alpha=extinction*(.71+.53*n)*${T(_)}*smoothstep(-.05,.092,y);
    if(style>.92)alpha=extinction*.83*smoothstep(-.05,.079,y);
    ${A>0?`
      float throat=smoothstep(.0,.57,u);
      float vent=smoothstep(${T(A-.061)},${T(A+.087)},y);
      col+=vec3(.44,.108,.023)*(.16+.48*fray)*(1.-throat)*vent*pulse(t);
      alpha*=vent;
    `:""}
  `),(n||l(4,11,23))&&R("strugi",Math.max(3,Math.round((l(4)?3:9)*Math.sqrt(F)*x)),7,`
      float u=uv.y;
      float seq=t*rate;
      float stir=angle+u*7.7-seq*5.7;
      float reach=1.;
      ${f?"":"reach=(1.-exp(-phase*25.))*(1.-smoothstep(.41,.96,phase));"}
      float extent=${T(l(4)?3.94:l(11,23)?3.67:k)}*(1.-.45*i)*reach;
      pos.xz=polar(angle)*b*${T(l(4)?.01:u)}*(1.-u*.34);
      pos.y=.032+extent*u;
      pos.x+=src;
      if(mode==2.)pos.y*=.77+.22*cos(t*5.);
      if(mode==6.)pos.y*=1.22;
      pos.xz+=wind*(.02+.061*extent)*u*u;
      pos.xz+=polar(stir)*.16*u*swirl+polar(stir*.66)*.21*u*turb;
      rad=(.71+.28*e)*${T(l(4)?.062:l(6)?.88:.52)}*spread;
      if(style>.34)pos.xz+=polar(seq*2.-u*5.13)*u*.38;
      vec3 axis=mat3(modelViewMatrix)*vec3(wind.x*.088*u,1.,wind.y*.088*u);
      vec2 side=vec2(axis.y,-axis.x)/max(.21*zoom,length(axis.xy));
      bill=side*rad*position.x*(.59+.53*u);
      flow=vec4(reach,u,59.*a,seq);
    `,`
      vec3 p=vec3(q.x*1.67,u*4.68-flow.w*3.86,s+flow.w*.97);
      float n=field(p+vec3(sampleField(p*.84),sampleField(p+4.23),sampleField(p+12.6)));
      float x=abs(q.x+.34*(n-.5));
      float shape=.73-.62*u-x+(n-.5)*.81;
      if(style>.36)shape=.72-.71*u-abs(q.x+.23*sin(6.6*u-t*5.+s))+.11*(n-.5);
      float energy=.97-.61*u-.31*x+.48*(n-.49);
      col=heat>.5?temp(energy):mix(diffuse,pale,n*.72);
      alpha=smoothstep(-.19,.28,shape)*(.49+.38*n);
      if(style>.9)alpha=step(.02,shape);
      alpha*=smoothstep(.0,.091,u)*(1.-smoothstep(.68,1.,u))*(1.-smoothstep(.72,.99,abs(q.x)));
      ${l(4,11,23)?"alpha*=.49;":""}
    `,{segments:Math.max(14,Math.round(42*b))}),!l(4,12,13)){let r=Math.round((G?1124:n?423:l(22)?203:287)*x*F),C=l(10,16,24),g=l(14),Y=l(2,8,9,18,19,21,22,23);R("ziarna",r,9,`
      float rate0=(.29+.48*e)*rate;
      float u=${f?"fract(a+t*rate0)":"sat((age-.106*d-(mode==2.&&b>.5?.34:0.))*(1.71+e*.72))"};
      float alpha=smoothstep(.0,.038,u)*(1.-smoothstep(.63,1.,u));
      float p=${T(l(8,18)?4.69:l(9)?1.37:l(22)?.54:l(2)?2.4:3.26)};
      p*=spread*(.32+.69*f);
      float depth=.0;
      vec3 prev=vec3(0.);
      for(int pass=0;pass<2;pass++){
        float lag=pass==0?.019:.0;
        float age0=max(.0,u-lag*rate0);
        float ft=t-lag;
        float a0=angle+age0*(mode==1.?4.1:.28);
        pos=vec3(src,.044,.0);
        ${C?`
          pos.xz+=vec2((b-.5)*8.72,(c-.5)*5.82);
          pos.xz+=wind*(age0-.5)*1.71;
          pos.y+=5.82*(1.-age0);
          pos.xz+=polar(a0+ft*2.35)*.27*turb;
          ${l(24)?"pos.x=-2.71+age0*5.3;pos.y*=.56;":""}
        `:g?`
          pos.xz+=vec2((age0-.5)*12.,(d-.5)*6.31)+wind*(age0-.5)*.73;
          pos.y+=3.56*c*c*sin(age0*3.14)+.08*cos(4.96*ft+d);
        `:Y?`
          float rise=4.*age0*(1.-age0);
          pos.xz+=polar(a0)*${T(l(9)?.71:l(22)?.81:2.63)}*spread*d*age0;
          pos.y+=p*rise;
          pos.xz+=wind*age0*age0*.21;
          ${l(9)?"pos.xz+=polar(b*tau)*1.54*c;":""}
          ${l(19)?"pos.xz+=polar(a0)*2.63*age0;pos.y*=.55;":""}
        `:`
          pos.xz+=polar(a0+ft*1.43)*d*(.44+age0*.97);
          pos.y+=${T(A)}+4.84*age0;
          pos.xz+=wind*age0*age0*.74;
          ${l(3)?"pos.x-=3.46*age0;":""}
          ${l(15)?"pos.xz+=polar(ft*3.21+angle+age0*7.91)*(.27+.89*age0);":""}
        `}
        if(mode==6.)pos.y*=1.17;
        if(pass==0)prev=pos;
      }
      vec2 delta=(mat3(modelViewMatrix)*(pos-prev)).xy/zoom;
      float dist=length(delta);
      vec2 along=dist>.0001?delta/dist:vec2(0.,1.);
      float width=(.007+.019*pow(f,4.))*(1.+.82*style);
      width*=1.+magma*(.63+1.38*pow(c,2.4));
      ${l(17,19,20,24)?"width*=1.98;":""}
      float streak=.48*dist*(.28+.72*e)*(1.+magma*(2.63+3.1*pow(d,3.)));
      if(style>.39)streak*=style>.92?.54:2.21;
      pos=mix(pos,prev,.5);
      bill=along*(width*1.76+streak)*position.x+vec2(-along.y,along.x)*width*position.y;
      flow=vec4(alpha,u,a,streak/width);
    `,`
      float len=flow.w;
      float d=length(vec2(max(.0,abs(q.x)*(1.76+len)-len),q.y));
      alpha=1.-smoothstep(.13,.96,d);
      col=mix(chroma,diffuse,.38+.77*s);
      ${n||l(21)?`
        float energy=.52+.47*s+.18*q.x-.29*u;
        col=temp(energy);
        alpha*=.72+.35*s;
        ${h?`
          float pellet=abs(q.x-.57)+abs(q.y)*.87;
          float iron=smoothstep(.03,.93,d+.21*pellet);
          col=mix(col*1.13,col*.42,iron);
          alpha*=.67+.33*smoothstep(-.83,.11,q.x);
        `:""}
      `:""}
      if(style>.92)alpha=step(d,.68);
      ${l(7,10,16,17,20,24)?"alpha*=.79+.21*sin(s*37.+t*7.6);":""}
    `,{volume:!1,add:n&&!h})}return(r,C=0,g=0)=>{let Y=Math.min(1,Math.max(0,r/p)),j=r,P=Math.min(1,Y*34,(1-Y)*7.5),V=f?1:P*P*(3-2*P);E.ramp.value=V,E.time.value=j,E.phase.value=Y,E.gust.value.set(C,g),s.visible=V>0}}import*as Et from"three";function _n(s,t,e,a){let o=t===3,l=t===12,f=t===20,p=a?4:e>.8?10:e>.55?7:4,d=`
    ${o?`
    float rad=1.09+.064*sin(2.4*t);
    vec3 centre=vec3(0.,2.52+.09*sin(t*1.6),.0);
    vec3 radii=vec3(rad,1.23+.09*cos(t*2.7),rad);
  `:l?`
    float r=2.64*smoothstep(.0,.58,phase)+.13;
    vec3 centre=vec3(0.,2.28,0.);
    vec3 radii=vec3(1.,.82,.79)*r;
  `:f?`
    vec3 centre=vec3(.0,2.38,.49);
    vec3 radii=vec3(1.13+.091*sin(t*2.3));
  `:`
    vec3 centre=vec3(.0,2.46,.0);
    vec3 radii=vec3(.76+.17*sin(t*1.47));
  `}
    centre=bent(centre);
    radii*=vec3(reach,heightScale,min(reach,1.07));
  `;return s(o?"wave core":l?"compression front":f?"void lens":"star heart",5,1,1,1,`
    ${d}
    vec3 eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
    vec3 facing=normalize(eye-centre+vec3(.00001));
    vec3 right=normalize(cross(abs(facing.y)<.98?vec3(0.,1.,0.):vec3(1.,0.,0.),facing));
    float sizeMax=max(max(radii.x,radii.y),radii.z);
    float perspective=min(1.43,1.06+.81*pow(sizeMax/max(length(eye-centre),.02),2.));
    p=centre+(right*q.x+cross(facing,right)*q.y)*perspective*sizeMax;
    rayStart=(eye-centre)/radii;
    rayEnd=(p-eye)/radii;
  `,`
    vec3 rd=normalize(rayEnd);
    vec3 closest=rayStart-dot(rayStart,rd)*rd;
    float radius=length(closest);
    float aa=clamp(.84*fwidth(radius),.002,.066);
    if(radius>1.08+aa)discard;
    vec3 lightDir=normalize(vec3(-.48,.76,.53));
    vec3 field=closest*3.68+vec3(.0,t*.53,.21*t);
    float cells=billow(atlas,field+randSeed);
    float rip=slab(atlas,field*3.67+.88*cells);
    float sd=radius-1.+${o?".11*(cells-.5)+.028*(rip-.5)":l?".044*(cells-.5)":".017*(cells-.5)"};
    float edgeLight=exp(-abs(sd)/(.016+aa))*(.023/(.023+aa));
    float cover=1.-smoothstep(-aa-.012,aa+.012,sd);
    float z=sqrt(max(.0,-sd*(2.+sd)));
    vec3 p=closest-rd*z;
    vec3 n=normalize(p+.00001+.059*vec3(cells-.5,rip-.5,.0));
    vec3 domain=p*vec3(3.54,4.87,3.54)+vec3(randSeed,t*.39,-.19*t);
    ${o?`
      float h=billow(atlas,domain+cells*.83);
      float vein=billow(atlas,domain*2.26+vec3(h*.66,0.,.39*t));
      vec3 normal=normalize(n+vec3(h-.5,vein-.5,rip-.5)*.51);
      float fr=pow(1.-sat(dot(-rd,normal)),3.16);
      vec3 reflection=reflect(rd,normal);
      float sky=smoothstep(-.16,.41,reflection.y);
      float glint=pow(sat(dot(reflection,lightDir)),93.);
      vec3 bend=refract(rd,normal,.76);
      float mist=.0;
      float caustics=.0;
      for(int i=0;i<${p};i++){
        float f=(float(i)+.5)/float(${p});
        vec3 drop=p+bend*(2.*z*f);
        vec3 fluid=vec3(drop.x+drop.y*.5,drop.y,drop.z)*vec3(3.8,6.12,3.8);
        float swarm=slab(atlas,fluid+vec3(.23*t,-.73*t,.0)+randSeed);
        float ridge=slab(atlas,fluid*1.34+.63*swarm+1.6*vec3(.24*t,.0,-.17*t));
        mist+=max(.0,swarm*.61+.39*ridge-.38);
        caustics+=exp(-abs(swarm+ridge*.56-.83)*38.)*(.24+.92*f);
      }
      vec3 tint=mix(deep*.46,mid*.83,sat(1.-z*1.1+mist*${(1.6/p).toFixed(4)}));
      col=tint+hot*(caustics*${(1.36/p).toFixed(4)}+.13*h);
      col+=hot*(.5*sky*fr+glint*3.4+.84*edgeLight+pow(fr,.66)*.42);
      col+=hot*(.69*exp(-abs(vein-.54)*46.)*pow(1.-sat(z),.48));
      float boundary=exp(-abs(sd+.036+.01*vein)*36.);
      col+=hot*(1.84*boundary+.33*fr+.71*edgeLight);
      alpha=cover*(.89+.12*fr)+.52*edgeLight;
    `:l?`
      float offset=radius+.08*(cells-.5);
      float echo=exp(-abs(offset-.893)*74.)+.47*exp(-abs(offset-.78)*94.);
      float trail=slab(atlas,closest*10.+2.71*cells+vec3(.0,-t*.58,.0));
      float breath=pow(abs(dot(lightDir,n)),2.);
      float mist=pow(1.-sat(z),1.25)*(.4+.56*trail);
      col=mid*(.44+breath*.86)+hot*(edgeLight*1.93+echo*.65+.91*mist);
      col+=hot*(2.22*edgeLight+.88*echo*smoothstep(.41,.72,cells));
      alpha=cover*(.061+mist*.64+.61*echo*trail)+edgeLight*.94;
      alpha*=1.-smoothstep(.59,.87,phase);
    `:`
      vec2 halo=vec2(length(closest),atan(closest.y,closest.x+.00001));
      float windings=cos(halo.x*36.+6.*cells-t*1.72+sin(halo.y*3.-t)*2.);
      float plasma=billow(atlas,domain*1.8+vec3(.0,t*.61,.37*t)+cells*2.);
      float jet=pow(.5+.5*windings,4.)*smoothstep(.24,.91,plasma);
      float rim=exp(-abs(halo.x-.782)*11.)*(.27+1.44*jet);
      ${f?`
        float horizon=smoothstep(.612,.661,halo.x+.029*(rip-.5));
        col=mix(deep*.015,mid*(.18+jet*2.)+hot*rim*.76,horizon);
        col+=hot*(1.71*exp(-abs(halo.x-.638)*96.)+.54*edgeLight);
        float tilted=closest.y-.31*closest.x;
        float ray=exp(-abs(tilted)*52.)*smoothstep(.56,.71,halo.x);
        col+=mix(mid,hot,.46)*ray*1.72;
        alpha=cover*(1.-smoothstep(.88,1.04,halo.x));
      `:`
        float brightness=pow(sat(.47*cells+.82*plasma+.25*rip),3.7);
        col=mid*(.36+1.78*brightness)+hot*(brightness*1.74+rim+.69*edgeLight);
        alpha=cover*(.78+.22*z);
      `}
    `}
  `),d}function Dn(s,t){let e=Number.isInteger(t.variant)?t.variant:t.id-1741,a=Math.floor(e/10),o=e%10,l=(...V)=>V.includes(a),f=l(13,14,15),p=l(0,1,2,3,4,23),c=l(5,10,11,12),d=l(6,7,8,9),n=l(4,23),h=l(17,18),w=l(16),G=l(19,20,21,22),M=t.style==="cinematic",v=t.style==="natural",T=t.style==="toon",m=t.style==="stylized",A=t.duration||4,S=o===6?1:o===7?2:o===9?3:0,k=[2,1,1,3,2,6,1,2,1,3,8,3,6,5,9,3,6,9,8,12,6,5,3,3][a]+S,u=[1,.81,.62,.43][t.lod]??1,x=t.quality==="eco"?.58:t.quality==="ultra"?1.18:1,b=(t.density||1)*x*(M?1:v?.79:m?.42:.22),F=[1,.72,1.22,.91,.98,1.24,.82,.62,.48,1.16][o],z=[1,.78,1.16,.94,.92,1.07,1.08,.94,.84,1.11][o],O=[1,.83,1.07,.94,1.22,.61,1.1,.98,.91,1.07][o],ie=[1,-1,.86,-1.24,.8,1.04,-.9,1.42,-.8,1.1][o],ae=((t.seed||t.id)^Math.imul(e+7,1799228463))>>>0,N=()=>(ae=Math.imul(ae,1664525)+1013904223>>>0)/4294967296,W=ga(N),U=V=>({value:V}),E={t:U(0),phase:U(0),life:U(1),drift:U(new Et.Vector2),atlas:U(W),deep:U(new Et.Color(t.colors[0])),mid:U(new Et.Color(t.colors[1])),hot:U(new Et.Color(t.colors[2])),flowCount:U(k),hand:U(ie),reach:U(z),heightScale:U(O),girth:U(F),variation:U(o),style:U(M?0:v?1:m?2:3),energy:U(t.turbulence??1),randSeed:U(N()*37)},oe=`
    ${_a}
    uniform sampler2D atlas;
    uniform vec3 deep,mid,hot;
    uniform vec2 drift;
    uniform float t,phase,life,flowCount,hand,reach,heightScale,girth,variation,style,energy,randSeed;
    varying vec2 uv0,flowCoord;
    varying vec3 world,rayStart,rayEnd,streamNormal;
    varying vec4 info;
    const float tau=6.28318530718;
    float sat(float x){return clamp(x,0.,1.);}
    float bell(float x){return sat(4.*x*(1.-x));}
    float N(vec2 uv) {
      vec2 f=fract(uv);
      return texture2D(atlas,(floor(uv)+f*f*(3.-2.*f)+.5)/256.).r;
    }
    float V(vec2 m){
      const mat2 r=mat2(1.59,1.39,-1.39,1.59);
      float v=.55*N(m);m=r*m+18.47;
      v+=.26*N(m);
      ${u>.6?"m=r*m+11.25;v+=.13*N(m)+.06*N(r*m);":"v+=.095;"}
      return v;
    }
    vec2 polar(float a){return vec2(cos(a),sin(a));}
    vec3 palette(float h){return mix(mix(deep,mid,sat(2.*h)),hot,sat(2.*h-1.));}
    float lifeOf(float z){return smoothstep(.0,.13,z)*(1.-smoothstep(.59,1.,z));}
    vec3 bent(vec3 p){
      p.x*=reach;
      p.y*=heightScale;
      p.z*=min(reach,1.07);
      p.xz+=drift*min(p.y,5.)*.014;
      if(variation==3.)p.x*=cos(phase*tau*.62);
      if(variation==5.)p.x+=.22*sin(phase*tau*.93+.27*p.y);
      if(variation==7.)p.z+=.34*sin(3.*p.y+phase*tau);
      if(variation==9.)p.xz*=1.+.069*cos(phase*tau*2.-p.y);
      return p;
    }
  `;function X(V,$,q,L,le,ee,ne,ue=""){let fe=Math.max(1,Math.round(q)),y=new Et.InstancedBufferGeometry,I=[],H=[];for(let Me=0;Me<=le;Me++)for(let Te=0;Te<=L;Te++){I.push(Te/L,Me/le,0);let qe=Me*(L+1)+Te;Te<L&&Me<le&&H.push(qe,qe+1,qe+L+1,qe+L+1,qe+1,qe+L+2)}y.setIndex(H),y.setAttribute("position",new Et.Float32BufferAttribute(I,3));let Q=new Float32Array(fe*4),ce=new Float32Array(fe*4);for(let Me=0;Me<fe;Me++)Q.set([N(),N(),N(),N()],Me*4),ce.set([N(),N(),Me,(Me+.5)/fe],Me*4);y.setAttribute("attrA",new Et.InstancedBufferAttribute(Q,4)),y.setAttribute("attrB",new Et.InstancedBufferAttribute(ce,4)),y.instanceCount=fe;let ge=new Et.ShaderMaterial({name:"Elemental \xB7 "+V,uniforms:E,side:Et.DoubleSide,transparent:!0,depthWrite:!1,toneMapped:!1,vertexShader:oe+ue+`
        attribute vec4 attrA,attrB;
        void main(){
          float a=attrA.x,b=attrA.y,c=attrA.z,d=attrA.w,e=attrB.x,f=attrB.y;
          float j=attrB.z,i=attrB.w,u=position.x,v=position.y;
          vec2 q=position.xy*2.-1.;
          rayStart=vec3(0.);rayEnd=vec3(0.);streamNormal=vec3(0.);
          uv0=q;flowCoord=position.xy;info=vec4(a,b,c,1.);
          vec3 p=vec3(0.),velocity=vec3(0.,1.,0.);vec2 size=vec2(0.);
          ${ee}
          world=(modelMatrix*vec4(p,1.)).xyz;
          vec4 mv=modelViewMatrix*vec4(p,1.);
          vec2 dir=(modelViewMatrix*vec4(velocity,0.)).xy;
          dir/=max(length(dir),1.e-6);
          mv.xy+=mat2(dir.y,-dir.x,dir.x,dir.y)*(q*size)*length(modelViewMatrix[0].xyz);
          gl_Position=projectionMatrix*mv;
        }`,fragmentShader:oe+`
        vec3 facet(vec3 rip){
          vec3 n=cross(dFdx(world),dFdy(world));
          return normalize(n*inversesqrt(max(dot(n,n),1.e-18))+rip+vec3(.00001));
        }
        float edge(float x,float target){float w=max(fwidth(x)*.68,.005);return 1.-smoothstep(target-w,target+w,x);}
        void main(){
          vec3 col=hot;
          float alpha=info.w;
          vec2 q=uv0;
          ${ne}
          if(style==1.)col=mix(col,vec3(dot(col,vec3(.23,.66,.11))),.093)*.79;
          if(style==2.)col=mix(col,floor(col*8.+.5)/8.,.44);
          if(style==3.){col=floor(min(col,vec3(1.62))*5.+.41)/5.;alpha=smoothstep(.15,.23,alpha)*.95;}
          alpha*=life;
          if(alpha<.006)discard;
          gl_FragColor=vec4(max(vec3(0.),col),sat(alpha));
          #include <colorspace_fragment>
        }`});ge.forceSinglePass=!0;let we=new Et.Mesh(y,ge);we.frustumCulled=!1,we.renderOrder=$,we.name="Elemental \xB7 "+V,s.add(we)}let Z=`
    vec3 pointOn(float u,float k){
      float h=phase;
      float ang=k*tau/flowCount;
      float spin=h*tau;
      if(variation==6.)spin-=k*.48;
      if(variation==8.)spin*=1.24;
      vec3 p=vec3(0.);
      ${[`float a=ang+.74*spin+hand*(u*6.51+.65*sin(u*4.2-spin));
      float r=2.22-1.28*u+.41*sin(6.6*u-spin);
      p=vec3(r*cos(a),.16+u*4.33,r*.75*sin(a));`,`float strike=smoothstep(.17,.61,h);float x=2.*u-1.;
      float a=hand*6.1*u+spin+ang;
      p=vec3(mix(-1.3+1.67*cos(a),x*3.13,strike),.24+u*2.7+sin(a)*(1.-.77*strike)+.37*sin(7.*u+spin*2.),1.41*sin(a)*(.92-.64*strike));
      p.y+=bell(u)*sin(2.44*h)*1.3-2.15*smoothstep(.66,1.,h)*u;`,"p=vec3((u-.5)*5.,.04,0.);",`float a=u*tau+ang+.37*spin*hand;
      float tilt=.44+sin(ang+.24*spin)*.72;
      float r=1.99+.22*cos(a*3.+spin);
      p=vec3(1.17*r*cos(a),2.52+r*sin(a)*cos(tilt),r*sin(a)*sin(tilt));
      p.xz=mat2(cos(ang),sin(ang),-sin(ang),cos(ang))*p.xz;`,`float a=ang+u*5.7*hand+spin*.57;float rad=1.07+u*1.43;
      p=vec3(cos(a)*rad,.21+u*2.76+sin(4.5*u+h)*.46,rad*sin(a)*.64);`,`float x=(u-.5)*4.46;
      p=vec3(x*cos(ang)+.56*sin(4.*u+spin+ang),.05+bell(u)*(3.45+.84*sin(ang+spin)),x*sin(ang)*.71+.47*cos(u*5.+spin));`,"","","","",`float a=ang+spin*.43+hand*(u*4.26+sin(3.13*u+spin)*.6);float r=2.17+.52*sin(u*3.76+spin);
      p=vec3(cos(a)*r,.12+u*4.33+.14*sin(3.*a),.68*r*sin(a));`,`float a=u*3.8-1.9+spin*.26-.63;
      float signX=mod(k,2.)<.5?1.:-1.;
      p=vec3(signX*3.11*sin(a),.57+u*2.84+signX*.83*cos(a)+.21*cos(ang),1.46*cos(a)+.36*sin(ang));`,`float a=ang+hand*u*4.47+spin*.3;float r=2.64*smoothstep(.0,.58,h)+.13;
      p=vec3(r*sin(u*3.14)*cos(a),2.28-r*.82*cos(u*3.14),r*.79*sin(u*3.14)*sin(a));`,`float a=ang+hand*u*7.89-spin;float r=1.09+u*.88+.12*cos(3.*a+spin);
      p=vec3(r*1.18*cos(a)+.97*(u-.5),2.31+r*sin(a)+.24*cos(u*4.+spin),4.1*(u-.5));`,`float a=ang+hand*1.13*u+.34*spin;float r=.17+u*2.87;
      p=vec3(cos(a)*r,.13+bell(u)*(2.68+.54*cos(ang*3.+spin))+.63*(1.-u),r*.72*sin(a));`,`float a=hand*6.06*u+ang-spin*.84;
      p=vec3(2.37*cos(a)*sin(4.65*u+spin*.32),.13+u*4.37+.41*cos(a),1.47*sin(a));`,`float a=ang+.36*spin+hand*u;
      float y=.11+u*(3.46+.76*cos(ang));
      float fork=floor(t*10.)+k*7.;
      vec2 noise=vec2(N(vec2(u*19.,fork)),N(vec2(u*36.,fork+44.)))-.5;
      vec2 arc=polar(a)*(.42+u*2.44)+noise*vec2(.73,.64);
      p=vec3(arc.x,y+.46*noise.y,arc.y*.69);`,`float a=ang+.85*sin(4.2*u+ang)+.11*spin;
      float r=.19+pow(u,1.72)*(1.79+.67*sin(ang*7.))+.18*sin(9.*u+ang);
      p=vec3(cos(a)*r,.06+u*(3.73+.71*cos(ang*3.))+.54*sin(3.1*u),r*.77*sin(a));`,`float a=ang+hand*u*3.87+.34*spin+.23*sin(2.*spin+u*4.);
      float r=.44+u*(1.71+.46*cos(ang*5.));
      p=vec3(cos(a)*r,.14+u*(3.47+.71*cos(ang+spin))+.36*sin(u*7.+ang),r*.79*sin(a));`,`float signX=mod(k,2.)<.5?1.:-1.;
      float spread=smoothstep(.0,.48,h);float layer=1.-k/flowCount;
      p=vec3(signX*u*(1.16+1.86*spread),.62+u*(.87+3.26*layer)+1.11*bell(u),.44*cos(ang+u*4.)+.64*bell(u));`,`float a=ang+spin*.68+hand*7.7*u;float r=2.81*(1.-u)+.09;
      p=vec3(r*cos(a),2.38+.76*sin(a)+1.47*cos(ang)*(1.-u),1.96*u-1.32+r*sin(a)*.42);`,`float a=ang+.42*spin+hand*tau*u;float r=1.42+.8*(.5+.5*cos(ang+spin));
      p=vec3(1.28*r*cos(a),2.46+r*(.61*sin(a)+.29*cos(a)),r*sin(a)*cos(ang));`,`float a=ang+u*tau+spin*.29;float r=1.36+.77*cos(a*5.+ang+spin);
      r*=.27+.73*smoothstep(.0,.5,h);
      p=vec3(r*cos(a),2.54+r*sin(a),.82*sin(a*3.+ang));`,`float a=ang+hand*u*tau+.48*spin;float r=1.83+.24*sin(u*5.+spin+ang);
      p=vec3(r*cos(a),2.31+r*.94*sin(a),.95*sin(2.*a+ang));`][a]}
      p.xz+=vec2(.041*sin(u*17.+spin+ang),.052*cos(u*26.-spin+ang))*energy;
      p.y=max(.023,p.y);
      return bent(p);
    }
    vec3 onTrack(float u,float k,float theta,float dist) {
      vec3 p=pointOn(u,k);
      vec3 dir=normalize(pointOn(u+.001,k)-p+vec3(.000001));
      vec3 side=normalize(cross(dir,vec3(.106,.098,.984))+.00001);
      vec3 up=cross(dir,side);
      return p+(side*cos(theta)+up*sin(theta))*dist;
    }
    float trim(float u,float k){
      ${t.loop?"return 1.;":`float start=k/flowCount*(variation==6.?.22:.11);
      float reveal=smoothstep(.0,.43,phase-start);
      float tail=smoothstep(.62,1.,phase);
      return (1.-smoothstep(reveal-.084,reveal+.02,u))*smoothstep(tail-.09,tail+.025,u);`}
    }
  `,D=l(3,12,20,21)?_n(X,a,u,t.quality==="eco"):null,_=`
    vec3 noiseOffset=vec3(macro-.5,fine-.5,grain-.5)*.48;
    vec3 n=${a===2?"facet(noiseOffset)":"normalize(streamNormal+noiseOffset+vec3(.00001))"};
    if(dot(n,cameraPosition-world)<.0){
      n=-n;
      alpha*=.53;
    }
    vec3 eye=normalize(cameraPosition-world);
    float fresnel=pow(1.-sat(abs(dot(n,eye))),2.48);
    vec3 ref=reflect(-eye,n);
    float sky=smoothstep(-.26,.52,ref.y);
    float glint=pow(sat(dot(normalize(vec3(-.44,.68,.59)),ref)),62.);
    float thickness=sat(dot(n,eye)*(.56+.44*grain));
    vec3 absorption=exp(-(vec3(1.34,.36,.19)+.73*deep)*thickness);
    vec3 waterBody=mix(deep*.17,mid*.56,.18+.44*macro)*absorption;
    vec3 refracted=refract(-eye,n,.755);
    vec3 flow=world*vec3(2.61,3.54,2.61)+refracted*(.46+.96*thickness)+vec3(.0,-.96*t,randSeed);
    float sheet=slab(atlas,flow+macro);
    float corrugation=slab(atlas,flow*1.86+sheet*1.24);
    float thread=abs(sheet+.48*corrugation-.719);
    float line=.024/max(.024,fwidth(thread));
    float focused=exp(-thread/(.025+.29*fwidth(thread)))*line;
    waterBody+=hot*absorption*(.018+.32*focused+.14*smoothstep(.57,.84,sheet));
    vec3 surface=mix(deep*.18,hot*.31,sky);
    col=mix(waterBody,surface,.14+.77*fresnel);
    col=mix(col,hot*(.42+.66*grain),sat(foam*(.15+.65*smoothstep(.57,.84,corrugation))));
    float bands=.5+.5*sin(18.*macro+13.*grain+3.1*fine);
    float caustic=smoothstep(.91,.99,bands)*(1.-fresnel);
    float sunPath=pow(sat(dot(normalize(vec3(.54,.42,-.8)),ref)),21.);
    col+=hot*(.012*sky+glint*2.9+sunPath*.49+.094*caustic);
    col+=hot*pow(fresnel,.64)*(.016+.22*sheet);
    col=mix(col,hot*1.04,fresnel*.11);
  `,B=`
    vec2 h=q*2.1+flowCoord*34.;
    float n=V(h+V(h*1.52-t*.41)*1.3);
    float m=smoothstep(.03,.85,n+.03-dot(q,q)*.68);
    col=mix(mid,hot,n)*.72;
    alpha*=m*sat(1.-dot(q,q));
  `,i=`
    float drop=length(q-vec2(0.,clamp(q.y,-.33,.24)))-.584-.21*q.y;
    float shine=pow(sat(1.-length(q-vec2(-.22,.37))),4.);
    float rim=edge(abs(drop+.08),.065);
    col=mix(mid*.72,hot,.34+.43*rim);
    col+=hot*(shine*2.4+.24*info.z);
    alpha*=edge(drop,.0)*(.62+.31*rim+.27*shine);
  `,r=`
    float h=max(.0,1.-dot(q,q));
    float core=sat(1.-abs(q.x)*3.-q.y*q.y*1.23);
    col=palette(.39+.61*info.y)*(.74+1.91*core)+hot*core;
    alpha*=sat(h*h*.45+core);
    if(style==3.)alpha=info.w*edge(abs(q.x)+abs(q.y),.85);
  `;function C(){let V=[.34,.29,0,.24,.14,.26,0,0,0,0,.14,.21,.21,.32,.27,.39,.042,.087,.048,.14,.35,.095,.102,.136][a],$=u<.48?1:u<.7?2:M?4:v?3:2,q=Math.max(5,Math.round((T?8:m?10:p?17:12)*(.27+.73*u))),L=Math.max(33,Math.round((w?127:h?68:112)*u*(x>1?x:1)));X("flow",5,k*$,q,L,`
      float k=mod(j,flowCount);
      float layer=floor(j/flowCount);
      float z=v;
      float angle=tau*u;
      float lifeSpan=trim(z,k);
      float stream=z*14.-t*4.4+k*5.+randSeed;
      float pulse=N(vec2(stream*1.23,k*4.+layer));
      float vapor=V(vec2(z*7.7-t*1.6+layer*7.,sin(angle)*1.22+cos(angle)*.55+k*11.));
      float width=${V.toFixed(4)}*girth*(.56+.57*pulse+.39*vapor);
      if(style==1.)width*=.81;
      if(style==2.)width*=1.24;
      float span=pow(bell(z),style>1.?.74:.39);
      width*=.04+.95*span;
      ${h?"width*=1.34-z;":""}
      float theta=angle;
      // Periodic sampling avoids a visible seam where the tube wraps.
      vec2 circumference=polar(angle);
      vec3 flowP=vec3(circumference*(1.71+energy*.32),stream*.73);
      float warp=slab(atlas,flowP+randSeed);
      float tide=slab(atlas,flowP*2.9+warp+3.3);
      if(style<2.5)width*=1.+(.61*(warp-.5)+.28*(tide-.5))*min(1.63,energy);
      float dist=width;
      if(layer>.5){
        float phi=layer*2.47+18.*z-t*3.13;
        float offset=width*(.72+layer*.52);
        vec2 crossSection=polar(phi)*offset+polar(angle)*width*(layer>1.5?.104:.187);
        theta=atan(crossSection.y,crossSection.x);
        dist=length(crossSection);
      }else if(style>1.5){
        vec2 brush=polar(angle)*vec2(1.63,.32);
        brush=mat2(cos(3.*z),sin(3.*z),-sin(3.*z),cos(3.*z))*brush;
        theta=atan(brush.y,brush.x);
        dist=width*length(brush);
      }
      ${p||c||f?`
      if(layer<.5&&style<1.5){
        vec2 surface=polar(theta)*vec2(1.32+.41*vapor,.39+.26*pulse);
        float tilt=2.61*z+.44*sin(9.*z+k*1.82)+t*.51;
        vec2 R=polar(tilt);
        surface=mat2(R.x,R.y,-R.y,R.x)*surface;
        theta=atan(surface.y,surface.x);
        dist=width*length(surface);
      }`:""}
      vec3 spine=pointOn(z,k);
      vec3 tangentN=normalize(pointOn(z+.001,k)-spine+vec3(.000001));
      vec3 side=normalize(cross(tangentN,vec3(.106,.098,.984))+.00001);
      vec3 axis=side*cos(theta)+cross(tangentN,side)*sin(theta);
      ${p||f?"if(layer>.5)dist*=.62+.51*warp;":""}
      p=spine+axis*(dist*lifeSpan);
      streamNormal=normalize(mat3(modelMatrix)*axis);
      ${D?`
      ${D}
      rayEnd=(p-centre)/radii;
      rayStart=normalize(((inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-p)/radii);
      `:""}
      flowCoord=vec2(z*13.-t*3.4,angle+13.*k+12.*layer);
      info=vec4(z,layer,vapor,lifeSpan*(layer>.5?.77:1.));
    `,`
      float z=info.x;
      float layer=info.y;
      vec2 uv=flowCoord;
      float grain=V(uv*.74+.31*info.z);
      float macro=V(uv*vec2(.66,1.51)+grain);
      float fine=N(uv*vec2(4.,7.)-macro*2.);
      float fibre=V(uv*vec2(.76,3.8)+macro*.84);
      float density=.39*macro+.27*grain+.2*fine+.14*fibre;
      float foam=smoothstep(.46,.79,density+.08*fibre);
      float rim=1.-sat(abs(dot(facet(vec3(.00001)),normalize(cameraPosition-world))));
      ${D?`
        float along=dot(rayEnd,rayStart);
        float distanceFromCore=length(rayEnd-min(along,0.)*rayStart);
        alpha*=mix(${a===12?".44":a===3?".19":".04"},1.,smoothstep(.85,1.08,distanceFromCore));
      `:""}
      ${p?_+`
        float swell=slab(atlas,world*3.86+vec3(randSeed,t*.74,.0));
        float sail=smoothstep(.16,.42,swell*.73+.27*macro);
        col+=hot*(layer>.5?.081:.002)*swell;
        col*=.67+.44*swell;
        alpha*=sail;
        float mistLine=1.-smoothstep(.02,.23,abs(fibre-.57));
        alpha*=(.44+.36*foam+.13*mistLine)*smoothstep(.28,.61,density);
        col+=hot*(.12+.33*foam)*mistLine*fresnel;
      `:f?`
        vec3 plasma=world*vec3(3.43,1.31,3.43)+vec3(.11*t,-1.67*t,randSeed);
        float convection=slab(atlas,plasma+.63*grain);
        float flames=billow(atlas,plasma*1.59+convection*2.31);
        // A chord through a thin, moving shell. Hot filaments illuminate
        // the near soot layer, and shaded lobes remain visible on the rear.
        vec3 eye=normalize(cameraPosition-world);
        vec3 normal3=normalize(streamNormal+.054*(vec3(macro,fine,fibre)-.5));
        float thickness=sat(abs(dot(normal3,eye)));
        float interior=slab(atlas,plasma-.67*thickness*eye+convection);
        float ember=.141*grain+.119*macro+.08*fibre+.232*convection+.29*flames+.138*interior;
        float core=smoothstep(.587,.761,ember);
        float vein=exp(-48.*abs(ember-.634));
        float folds=smoothstep(.22,.91,abs(normal3.y)+.24*convection);
        float scattering=max(.042,dot(normal3,normalize(vec3(.32,.68,.72))));
        float soot=smoothstep(.32,.56,ember-.052*folds);
        col=deep*(.08+.31*soot)+mid*(.13+.85*scattering+.36*rim)*soot+hot*core*2.39;
        col+=mix(mid,hot,.4)*vein*(.27+.63*grain);
        col*=.54+.43*fine;
        if(layer>.5)col=mix(col,hot*1.22,core*.53);
        alpha*=smoothstep(.339,.61,ember*.83+.17*fine)*(.61+.39*grain);
      `:c?`
        col=palette(.4+.58*fibre)*(.53+.43*grain)+hot*rim*.31;
        alpha*=smoothstep(.29,.64,density)*(.12+.26*macro+.21*rim);
        alpha*=.53+.47*smoothstep(.43,.74,fine+.17*grain);
        ${a===12?"alpha*=.48;":""}
      `:h?`
        vec3 n=facet(vec3(fine-.5,fibre-.5,grain-.5)*.38);
        float key=.26+.74*sat(dot(n,normalize(vec3(-.65,.73,.31))));
        col=mix(deep*.51,mid*.56,fibre*key);
        float vein=smoothstep(.53,.8,macro+.16*fine)*(.51+.49*sin(z*16.-t*2.8+info.z));
        col+=mid*vein*1.7+hot*.56*pow(rim,2.)*fibre;
        if(layer>.5)col=mix(mid*.52,hot,vein);
      `:w?`
        float thread=pow(sat(abs(dot(normalize(streamNormal),normalize(cameraPosition-world)))),2.);
        float high=pow(.5+.5*cos(z*24.-t*13.4),3.);
        col=mix(deep*.73,mid*1.22,.16+.74*thread)+hot*thread*(1.2+1.23*high);
        if(layer>.5)col=mix(col,mid,.71);
        alpha*=.73+.24*sin(t*29.+grain*3.);
      `:`
        float value=.63*grain+.37*fibre;
        col=palette(.26+.79*value)*(.52+.92*rim+foam*1.8);
        col+=hot*pow(rim,4.)*macro;
        alpha*=.37+.63*smoothstep(.27,.64,value);
        ${a===20?"col=mix(deep*.12,col,.067+pow(rim,3.)*.4);alpha*=.57;":""}
        ${a===19||a===21||a===22?`
        float key=sat(dot(facet(vec3(.001)),normalize(vec3(-.25,.78,.36))));
        float sheen=pow(.5+.5*sin(world.z*4.73-t*2.11+macro*3.),4.);
        col=col*(.24+.37*key+.3*sheen)+hot*pow(rim,7.)*.29;
        alpha*=.57+.39*sheen;
        `:""}
      `}
      float filament=sin(fibre*22.+uv.y*4.+grain*3.)*.5+.5;
      float glintLine=smoothstep(.84,.99,filament)*(.051/(.051+fwidth(fibre)))*rim;
      col+=hot*glintLine*.63;
      if(style==2.){
        col=palette(.22+.68*fibre+.15*rim)*1.24+hot*glintLine*.57;
        alpha*=smoothstep(.2,.48,grain+fibre*.39);
      }
      if(style==3.){
        col=palette(rim>.82?.01:macro>.63?.94:macro>.39?.58:.33);
        alpha=info.w*(layer>.5?.72:.98);
      }
    `,Z),X("drogi drobin",8,(h?1600:p?3800:w?2100:2900)*b,1,1,`
      float k=floor(c*flowCount);
      float z=fract(a+t*(.24+.38*f));
      ${h?"z=a;":""}
      float spread=(.13+.61*b*b)*(.29+.92*e)*girth;
      float angle=tau*d+t*(.74+.78*c);
      p=onTrack(z,k,angle,spread);
      velocity=(pointOn(z+.004,k)-pointOn(z,k))*200.;
      float age=fract(f+t*.72);
      p.xz+=drift*age*age*.037;
      float w=.0038+.013*pow(b,3.);
      size=vec2(w,w+.0017*length(velocity)*f);
      ${f?`
        p.y+=age*age*.47;
        p.xz+=drift*age*age*.084;
        size*=vec2(.82,1.28);
      `:p?`
        p.y-=age*age*.52;
        velocity.y-=age*1.31;
      `:c?`
        size=vec2(.003,.044+.039*b);
      `:h?`
        velocity.xy=polar(t*1.14+e*tau);
        p.y+=.36*sin(t*1.72+f*tau);
        size=vec2(.014+.044*b*b);
      `:""}
      ${w?"size*=vec2(.61,.43);":""}
      if(style>1.5)size*=1.76;
      info=vec4(z,b,c,trim(z,k)*lifeOf(z)*(.44+.56*f));
      ${h?"info.w*=.48+.52*abs(sin(t*1.35+e*tau));":""}
    `,p?i:r,Z),w&&X("rozwidlenia",7,k*(M?13:8),4,u>.71?17:9,`
      float k=mod(j,flowCount);
      float z=.17+.78*d;
      float w=trim(z,k);
      float time=t*6.+a*7.;
      vec3 root=pointOn(z,k);
      vec3 outward=normalize(root-vec3(.0,root.y,.0)+vec3(.001));
      vec3 across=cross(outward,vec3(0.,1.,0.));
      vec3 tip=normalize(.87*outward+(a-.5)*3.1*across+vec3(.0,b*2.7-1.42,.0));
      vec2 jag=vec2(N(vec2(v*12.01,time)),N(vec2(v*19.31,time+36.)))-.5;
      float activeBand=smoothstep(.24,.56,N(vec2(time*1.7,j*3.42)));
      p=root+v*tip*(.63+1.11*f)+across*jag.x*v*.62;
      p.y+=v*jag.y*.53;
      p+=.018*(1.-v)*(across*cos(u*tau)+outward*sin(u*tau))*girth;
      info=vec4(u,v,c,w*activeBand*(1.-v));
    `,`
      float streak=.5+.5*cos(info.y*21.-t*14.+info.z);
      col=mid*1.43+hot*(.42+.79*streak);
      alpha*=.94;
    `,Z),T||X("otulina",6,(f?135:c?140:90)*b,1,1,`
      float k=floor(c*flowCount);
      float z=fract(a+t*(.164+.25*d));
      float arc=tau*b+t*.87;
      p=onTrack(z,k,arc,.46*e);
      p.xz+=drift*(.014+.033*f);
      velocity.xy=polar(arc);
      size=vec2(.38+.55*c)*girth;
      flowCoord=vec2(e,f);
      info.w=trim(z,k)*lifeOf(z)*${c?".34":p?".072":f?".146":".122"};
    `,f?`
      float n=V(flowCoord*33.+q*1.62-vec2(.12,1.)*t+V(q*3.7+.61*t));
      float heat=sat(n-.61*dot(q,q)+.23);
      col=deep*.49+mid*.81*heat+hot*1.4*pow(heat,4.);
      alpha*=smoothstep(.16,.76,heat)*sat(1.-dot(q,q));
    `:B,Z),h&&(X("luminous leaves",7,k*(M?37:21),4,7,`
        float k=mod(j,flowCount);
        float z=.12+.87*a;
        float grow=trim(z,k);
        float yaw=tau*c+t*.19;
        vec2 dirLeaf=polar(yaw);
        vec3 origin=pointOn(z,k);
        float blade=(.19+.44*f*f)*grow;
        vec3 axis=normalize(vec3(dirLeaf.x,.19+.76*e,dirLeaf.y));
        vec3 lateral=normalize(cross(axis,vec3(.11,.97,.07)));
        p=origin+axis*v*blade+lateral*q.x*blade*bell(v)*.23;
        p.y+=.095*bell(v)-.046*abs(q.x)*bell(v)+.16*sin(t*1.61+d*tau)*v;
        p.xz+=drift*.019*v;
        info=vec4(v,a,c,grow);
      `,`
        float veins=sin((info.x-.31*abs(q.x))*66.);
        float rib=pow(sat(1.-abs(q.x)),9.);
        float blossom=smoothstep(.41,.96,sin(info.y*21.-t*1.78)*.5+.5);
        col=palette(.14+.24*info.x+.08*veins+.22*rib);
        col+=(mid*1.48+hot*1.1*(rib+pow(info.x,5.)))*blossom;
        alpha*=.93;
      `,Z),X("kwiatostany",9,k*8,1,1,`
        float k=mod(j,flowCount);
        float z=.67+.31*a;
        p=pointOn(z,k);p.xz+=polar(tau*b)*.075;
        size=vec2(.11+.13*c);
        info.w=trim(z,k)*(.71+.29*sin(t*2.6+a*19.));
      `,`
        float d=length(q);
        col=mid*1.91+hot*pow(sat(1.-d),4.)*6.;
        alpha*=pow(sat(1.-d),2.);
      `,Z))}function g(){let V=a===9,$=[12,19,17,28,21,32][[4,6,7,8,9,23].indexOf(a)]+S*3,q=`
      vec3 block(float i,float j,vec3 p,float seed){
        float z=phase;
        float spin=hand*tau*z;
        float angle=i*tau;
        float yaw=angle,tilt=.12*sin(j*137.);
        vec3 base=vec3(0.);
        float rim=sin(j*3.1+12.);
        float scale=.88+.16*cos(j*61.3+1.);
        ${a===4?`
          float unfold=smoothstep(.03,.44,z-i*.21);
          angle=hand*(i-.5)*3.19;
          float radius=.51+1.63*unfold;
          base=vec3(radius*sin(angle),-.08,-cos(angle)*radius+.51);
          tilt=sin(angle)*-.53;
          yaw=angle;
          p*=vec3(.39,3.8*unfold*scale*scale,.46);
          p.y-=3.9*smoothstep(.71,.99,z-i*.03);
        `:a===6?`
          float x=(i-.5)*5.82;
          float h=z-i*.37;
          float raise=1.-pow(1.-smoothstep(.0,.24,h),2.7);
          tilt=hand*(-.21+.19*rim);
          yaw=.21*rim;
          base=vec3(x,-.09,.57*sin(6.6*x)+.33*rim);
          p*=vec3(.46,3.73*(.59+.54*bell(i))*scale,.58);
          p.y-=4.76*(1.-raise+smoothstep(.65,.94,z-i*.06));
          p.y+=.13*rim*sin(32.*h)*exp(-6.*abs(h-.21));
        `:a===7?`
          float orbit=angle+spin*(.78+.22*rim);
          float d=1.94+.49*cos(angle*3.+spin);
          base=vec3(d*cos(orbit),1.81+1.19*sin(orbit)+.52*cos(3.*angle+spin),.79*d*sin(orbit));
          yaw=orbit*1.82;tilt=angle-spin*.38;
          p.y-=.5;
          p*=vec3(.39,.89,.41)*(.4+seed)*scale;
        `:a===8?`
          float lane=mod(j,7.)/6.;
          float row=floor(j/7.)/3.;
          float h=z-row*.34-.09*abs(lane-.5);
          float rush=bell(sat((h-.02)*1.69));
          float d=(lane-.5)*5.44;
          base=vec3(d,-.18,(row-.5)*3.86+1.36*(h-.25));
          tilt=(lane-.5)*.54+.26*sin(h*tau);
          yaw=.22*rim;
          p*=vec3(.63,3.72*scale*(.48+.65*bell(lane)),.72);
          p.z+=p.y*.41;
          p.y-=4.32*(1.-rush);
        `:a===9?`
          float orbit=angle+spin;
          float d=2.06+.24*sin(spin*2.+angle*3.);
          base=vec3(d*cos(orbit),2.16+1.27*sin(orbit),.94*cos(orbit*2.+spin));
          yaw=orbit;tilt=orbit-1.57;
          p.y-=.37;
          p*=vec3(.15,1.77,.093)*scale;
        `:`
          float orbit=angle+spin*.68;
          float d=1.91+.26*cos(spin+angle*3.);
          base=vec3(d*cos(orbit),2.27+d*.94*sin(orbit),.95*sin(2.*orbit+angle));
          yaw=orbit;tilt=orbit-1.57;
          p.y-=.3;
          p*=vec3(.144,.92,.17)*scale;
        `}
        p.xy=mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*p.xy;
        p.xz=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*p.xz;
        return bent(base+p);
      }
    `;X("stone fragments",4,$,T?5:8,5,`
      float side=mod(floor(u*${T?"5.":"8."}+.5),${T?"5.":"8."});
      float cap=smoothstep(.7,1.,v);
      float rad=(1.-pow(v,${n||V?"3.":"12."}))*(.82+.37*N(vec2(side+j*4.,v*4.)));
      float y=v;
      ${!n&&!V?"y=mix(v,.92+.079*cos(c*17.),step(.78,v));":""}
      ${n?"rad*=1.-v*.44;":"rad*=.91+.26*bell(v);"}
      ${V?"rad=step(v,.91);":""}
      float a0=tau*u+.41*b;
      vec2 xz=polar(a0)*rad;
      y+=.081*(N(vec2(j,side+v*1.3))-.5)*bell(v);
      p=block(i,j,vec3(xz.x,y,xz.y),c);
      flowCoord=vec2(u*5.+j,v*6.);
      info=vec4(u,v,c,1.);
    `,`
      vec2 m=flowCoord;
      float stone=V(m+world.xy*1.14);
      float coarse=V(m*2.7+stone*2.);
      float fine=N(m*12.61);
      float grain=.53*stone+.31*coarse+.16*fine;
      vec3 n=facet(vec3(stone-.5,fine-.5,coarse-.5)*.32);
      vec3 eye=normalize(cameraPosition-world);
      float sun=sat(dot(n,normalize(vec3(-.57,.82,.39))));
      float edgeLight=pow(1.-sat(abs(dot(n,eye))),2.);
      float spec=pow(sat(dot(normalize(vec3(-.44,.68,.59)),reflect(-eye,n))),29.);
      ${n||V?`
        col=palette(.14+.42*grain)*(.23+.82*sun);
        col+=hot*(spec*2.43+edgeLight*.88);
        col+=mid*pow(info.y,3.)*1.67;
        alpha*=.89;
      `:`
        float strata=sin(m.y*6.38+.34*m.x+stone*3.74);
        float fissure=1.-smoothstep(.035,.112,abs(strata));
        float warmth=smoothstep(.2,.8,sin(phase*tau-info.y*2.7)*.5+.5);
        col=mix(deep*.44,mid*.83,grain)*(.35+sun*.86);
        col+=hot*edgeLight*.17;
        col+=mid*.41*spec;
        col=mix(col,deep*.13,fissure*.72);
        col+=mix(mid,hot,warmth)*fissure*pow(coarse,4.)*2.7;
      `}
      if(style>1.5)col=palette(.13+.51*sun+.21*edgeLight);
    `,q),X("rumowisko",7,Math.round((n?560:260)*b),5,3,`
      float age=fract(a+t*(.29+.51*b));
      float k=floor(c*${$.toFixed(1)});
      vec3 center=block((k+.5)/${$.toFixed(1)},k,vec3(.17,.61,.11),b);
      float s=(.013+.089*pow(b,3.))*lifeOf(age);
      vec2 rim=polar(u*tau+age*7.)*(s*bell(v));
      p=center+vec3(rim.x,s*q.y,rim.y);
      p.xz+=polar(d*tau)*(.39+age*.91)+drift*age*.08;
      p.y+=bell(age)*(.71+.84*c)-age*age*2.67;
      info.w=lifeOf(age);
    `,`
      vec3 n=facet(vec3(.03));
      float light=sat(.44+.51*dot(n,normalize(vec3(-.47,.73,.58))));
      col=palette(light*${n?".89":".56"});
    `,q),!n&&!V&&X("rock dust",8,103*b,1,1,`
      float age=fract(a+t*(.44+.36*f));
      float k=floor(c*${$.toFixed(1)});
      p=block((k+.5)/${$.toFixed(1)},k,vec3(.11,.12,.17),b);
      p.y=max(.071,p.y)+age*(.34+.63*e);
      p.xz+=polar(b*tau)*(.21+.83*age)+drift*age*.16;
      flowCoord=vec2(e,b);
      velocity.xy=polar(t*.43+tau*b);
      size=vec2(.62+.44*age);
      info.w=.37*lifeOf(age);
    `,B,q)}function Y(){let V=`
      vec3 wave(float x,float s) {
        float rise=smoothstep(0.,.44,phase);
        float peak=rise*(1.-smoothstep(.57,.96,phase));
        float bend=.64+.35*sin(phase*tau*.91+.16*x);
        float lift=smoothstep(.1,.82,s);
        float shape=.95+.077*cos(2.42*x-.51*t)+.042*sin(5.18*x+t*1.07);
        float ridge=smoothstep(.65,1.,s);
        float chop=N(vec2(x*4.23,s*13.-1.4*t))-.5;
        float curl=sin(clamp((s-.58)*7.5,0.,3.15));
        float z=2.41-5.31*s+ridge*2.79+2.42*phase+chop*.16*ridge;
        float bank=1.-smoothstep(.48,1.02,abs(x)/3.48);
        float y=.049+3.99*shape*peak*bank*lift*(.49+.54*curl);
        y*=1.-smoothstep(.41,.89,phase)*smoothstep(.78,1.,s);
        y+=.19*lift*chop*energy+.049*sin(24.*s-t*2.7)*lift;
        z+=lift*(.23*sin(x*1.17+t)+.073*cos(x*5.25-t)+.1*bend);
        return bent(vec3(x,y,z));
      }
    `;X("breaking wave",4,1,Math.round(132*u),Math.round(96*u),`
      p=wave(q.x*3.48,v);
      flowCoord=vec2(p.x*1.91,v*13.-t*3.98);
      info=vec4(v,q.x,u,1.);
    `,`
      float s=info.x;
      float warp=V(flowCoord*.53+1.);
      vec2 m=flowCoord+vec2(warp-.5,.11)*.69;
      float macro=V(m*2.44);
      float grain=V(m*4.6+warp*2.);
      float fine=N(m*29.3);
      float foam=sat(.84*smoothstep(.73,.97,s+(grain-.5)*.24)+.56*smoothstep(.42,.69,.45*grain+.31*macro+.24*fine)+smoothstep(.57,.78,warp+.14*(grain-.31))-.22);
      ${_}
      float mask=abs(info.y)+.24*(warp-.5)+.1*(macro-.5);
      alpha*=smoothstep(.0,.16,s)*smoothstep(.0,.13,1.-s+(grain-.5)*.24)*(1.-smoothstep(.69,1.,mask));
      if(style>=2.)col=palette(foam>.54?.96:macro>.51?.63:.32);
    `,V),X("kipiel",7,Math.round(5600*b),1,1,`
      float z=fract(a+t*(.89+.73*e));
      float x=(b-.5)*5.89;
      p=wave(x,.73+.14*c);
      p.z+=z*(.13+1.1*d);
      p.xz+=z*z*drift*.18+polar(c*tau)*z*.21;
      p.y+=bell(z)*(.074+.91*d)-z*z*1.37;
      velocity=vec3(.28*drift.x*z,1.-2.*z,1.15*d);
      float w=.004+.012*f*f;
      size=vec2(w,w+.016*e);
      info=vec4(z,d,e,lifeOf(z)*(1.-smoothstep(.3,.5,abs(b-.5))));
    `,i,V),X("wave mist",8,63*b,1,1,`
      float age=fract(a+t*.71);
      p=wave((b-.5)*5.62,.79+.13*c);
      p.y+=.17+.59*age;
      p.xz+=drift*age*.14;
      p.z+=.93*age;
      flowCoord=vec2(d,e);
      velocity.xy=polar(t*.47+tau*b);
      size=vec2(.42+.74*age);
      info.w=.42*lifeOf(age);
    `,B,V)}return a===2?Y():d||C(),(d||n)&&g(),X("impact zone",2,1,1,1,`
    p=vec3(q.x*3.69,.035,q.y*3.28);
    p.xz*=reach;
  `,`
    float r=length(q);
    float m=V(q*8.+t*.41);
    float d=V(q*22.-drift*t*.026);
    float w=sin(r*43.-t*5.+(d-.5)*2.12+(m-.5)*2.4);
    float ring=smoothstep(.62,.95,w)*(1.-smoothstep(.21,.82,r))*smoothstep(.16,.81,d);
    float pool=1.-smoothstep(.14,.83,r+.34*(m-.5));
    col=mix(deep*.36,mid,m*.61+.18);
    ${p?`col=mix(col,hot,ring*.48);col+=hot*pow(d,6.);
      alpha*=pool*.44+ring*.29;`:d?`
      col=deep*.29;
      alpha*=.76*pool;`:`
      col=mix(mid,hot,sat(m*.46+ring*.52));
      alpha*=pool*.22+ring*.11;`}
    if(style==3.)alpha=pool*.37;
  `),(V,$=0,q=0)=>{let L=j(V);E.phase.value=L/A,E.t.value=L,E.life.value=t.loop?1:P(0,.056,L/A)*(1-P(.79,1,L/A)),E.drift.value.set($,q)};function j(V){return Math.max(0,t.loop?V:Math.min(V,A))}function P(V,$,q){let L=Math.max(0,Math.min(1,(q-V)/($-V)));return L*L*(3-2*L)}}import*as lo from"three";function Gn(s,t,e){let a=t<2,o=`
    uniform float realmDepth;
    varying vec3 localPos,vEye;
    varying vec4 where;
    vec2 polar(float v){return vec2(cos(v),sin(v));}
    float power2(float a){return a*a;}
  `,l=`
    vec3 profile(float phi,float rad,float dist){
      float y=sin(phi);
      float side=cos(phi)<0.?-1.:1.;
      float edge=border(y);
      float z=dist+.31*sin(y*4.44+t*.36)*wake-.09*edge*edge;
      float x=axis(y)+side*(edge*rad);
      return vec3(x,y*(1.+(rad-1.)*.37)/.36,z);
    }
    void project(vec3 p){
      localPos=p;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      vEye=mv.xyz;
      gl_Position=projectionMatrix*mv;
    }
  `,f=[152,120,84,64][t],p=[30,24,16,10][t],c=s(new lo.PlaneGeometry(1,1,f,p),o+l+`
    void main(){
      float a=uv.x*2.*pi;
      float u=uv.y;
      float f=pow(u,1.36);
      float speed=.88+.16*sin(a*3.);
      float s=sin(a*9.+f*12.-t*.91);
      float glass=.5+.5*cos(a*7.+t*.73+u*5.);
      float r=1.006+.084*sin(pi*u)+u*(.24+.17*glass)+.09*u*s;
      float z=-f*(1.07+1.6*realmDepth)*wake*speed;
      vec3 p=profile(a,r,z);
      float twist=${[.37,.15,.13,.71,.13,1.68,.17,-.49][e]};
      p.xy=rot(twist*(.57+.26*sin(t*.71))*u)*p.xy;
      p.x+=u*u*wind.x*.039;
      where=vec4(u,a,glass,s);
      project(p);
    }`,o+_a+`
    uniform sampler2D atlas;
    void main(){
      float u=where.x,azimuth=where.y;
      vec3 n=normalize(cross(dFdx(vEye),dFdy(vEye))+vec3(.0000001));
      float fresnel=pow(1.-clamp(abs(dot(n,normalize(vEye))),0.,1.),2.);
      vec3 q=localPos*vec3(2.56,2.38,1.17);
      q.z+=t*1.3;
      float folds=billow(atlas,q+seed);
      float micro=slab(atlas,q*5.13+folds*3.);
      float wisp=slab(atlas,q*1.97+micro*.26+vec3(0.,-.73*t,.0));
      float arc=azimuth+.54*u+.73*(folds-.5);
      float band=.5+.5*sin(6.*arc+u*5.34+t*.82);
      float frac=fract(5.*u-t*.71+.19*sin(azimuth*7.)+.39*folds);
      float echo=exp(-19.*abs(frac-.5))*(.36+.84*wisp)*(.27+.67*band);
      float glow=exp(-abs(folds-.43)*19.)*.46+.17*fresnel;
      float vein=exp(-abs(wisp-.57)*46.)*smoothstep(.41,.84,micro);
      float dust=smoothstep(.71,.99,micro)*smoothstep(.65,.94,folds);
      vec3 glass=base*(.16+.37*folds)+accent*(.07+.29*folds+.54*echo);
      glass+=mix(accent,shine,.39+.47*band)*(.47*glow+.84*vein+echo+.3*dust);
      glass*=.48+.54*band+burst*.8;
      float a=smoothstep(.035,.46,wake)*(1.-smoothstep(.51,1.,u));
      a*=.68+.21*fresnel;
      gl_FragColor=vec4(glass,min(1.,a));END_COLOR
    }`,4);c.name="Rift \xB7 receding throat";let d=[5,4,3,5,4,6,3,6][e],n=new lo.InstancedBufferGeometry().copy(new lo.PlaneGeometry(1,1,f,a?8:4));n.instanceCount=Math.min(d,[6,5,3,2][t]);let h=s(n,o+l+`
    void main(){
      float row=float(gl_InstanceID);
      float k=row/${d}.;
      float depth=.32+realmDepth*.61;
      float s=uv.x*2.*pi;
      float v=2.*uv.y-1.;
      float flicker=.5+.5*sin(3.*s+(.72+.38*k)*t+row);
      float crest=sin(s*2.+t*.79+row*2.17);
      float z=.19+depth*(.27+1.62*k)*crest;
      float scale=.44+.45*flicker+.11*sin(7.*s+t*.72+row);
      float d=(.044+.45*k)*scale;
      ${e===1||e===6?`
        d*=.41+.34*sin(s*4.+t);
        z+=1.2*power2(cos(s))*sin(s*7.+t*.61+row);
      `:e===2?`
        d*=.77+.47*power2(sin(s*8.+k*3.1));
        z=.53*sin(s*2.+k*5.)+.61*k;
      `:e===4?`
        d=.12+.15*row+.018*sin(s*8.+row+t);
        z=.39+.28*sin(s*2.+t*.47+row)+.28*row;
      `:e===5?`
        z+=.58*sin(s*3.+t*1.26+k*13.);
        d+=.16*crest;
      `:e===7?`
        d*=1.33+.36*sin(s*3.+k*5.);
        z+=.56*cos(7.*s+k*4.+t);
      `:""}
      float width=(.049+.117*k)*(.84+.53*flicker);
      float cut=s*3.+t*.71+row;
      vec3 p=profile(s,1.+d+v*width*(.72+.38*cos(cut)),z+v*width*2.7*sin(cut));
      p.z*=wake;
      p.xy+=polar(s)*(.047+.171*k)*wake;
      if(form==5.)p.xy=rot(k*.46*sin(t*.84))*p.xy;
      where=vec4(v,s,row,flicker);
      project(p);
    }`,o+_a+`
    uniform sampler2D atlas;
    void main(){
      float w=where.x,phi=where.y,row=where.z;
      vec3 q=localPos+vec3(t*.14,-t*.47,seed+row*1.67);
      float folds=billow(atlas,q*2.71);
      float haze=slab(atlas,q*vec3(4.29,5.1,2.4)+folds*2.4);
      float h=w+.29*(haze-.5);
      float aa=clamp(.65*fwidth(h),.016,.86);
      float filament=(exp(-abs(h)/(.049+aa))+.68*exp(-abs(h+.58)/(.038+aa)))*(.17/(.17+aa));
      float arc=phi*3.+t*(.3+.04*row)+row*2.8;
      float sweep=.5+.5*cos(arc+.83*folds);
      float pulse=pow(sweep,10.);
      float structure=exp(-41.*abs(haze-.51))*smoothstep(.21,.76,folds);
      float strand=.031+.13*folds+.42*filament+.19*structure;
      float gate=smoothstep(.0,.71,wake)*(.29+.78*sweep);
      float alpha=(1.-smoothstep(.59,.99,abs(w)))*gate*strand;
      float drift=smoothstep(-1.3,1.28,localPos.z);
      vec3 tint=mix(accent,shine,clamp(filament*1.24+.26*structure+.29*drift,.0,1.));
      vec3 c=tint*(.79+1.13*filament+.67*pulse+.57*burst);
      gl_FragColor=vec4(c,alpha*(.36+.74*drift));END_COLOR
    }`,6,lo.AdditiveBlending);h.name="Rift \xB7 charged rim"}import*as nt from"three";function Nn(s,t){let e=Math.floor(t.variant/10),a=t.variant%10,o=e===4||e===6,l=t.style==="toon",f=t.style==="stylized",p=t.style==="natural",c=Math.max(0,Math.min(3,t.lod|0)),d=c<2&&t.quality!=="eco",n=new nt.Group;s.add(n),n.position.y=2.74,n.rotation.z=[-.15,-.83,1.57,.14,0,.51,-.08,-.26][e];let h=u=>({value:u}),w={realmCode:h(t.realm??1),realmDepth:h(t.depth??1),t:h(0),phase:h(0),wake:h(0),burst:h(0),seed:h((t.seed??t.id??0)%71*1.13),wind:h(new nt.Vector2),base:h(new nt.Color(t.colors[0])),accent:h(new nt.Color(t.colors[1])),shine:h(new nt.Color(t.colors[2])),styl:h(l?3:f?2:p?1:0),amp:h(t.turbulence??1),wide:h((t.aperture??1)*[1.64,.86,1.41,1.24,1.85,1.12,.66,1.55][e]),tilt:h(n.rotation.z),form:h(e),detail:h(a)},G=`
    #define RIFT_DETAIL ${d?1:0}
    uniform float t,phase,wake,burst,seed,styl,amp,wide,form,detail,tilt;
    uniform vec3 base,accent,shine;
    uniform vec2 wind;
    const float pi=3.14159265;
    float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    float axis(float h){
      return (.12*sin(4.5*h+t*.72)+.23*(noise(vec2(h*3.1,t*.26+seed))-.5)+.095*(noise(vec2(h*14.,seed))-.5))*amp
        +.013*wind.x*h*h;
    }
    float border(float h){
      float slope=1.-abs(h);
      float profile=max(0.,slope)*(1.+.26*sin(h*5.+t*.73)*amp);
      if(form==2.)profile=1.-h*h;
      if(form==4.)profile=1.-pow(abs(h),3.);
      if(form==5.)profile*=.43+.64*abs(sin(h*6.+t));
      return pow(max(0.,profile),.68)*wide*wake;
    }
  `;function M(u,x,b,F,z=nt.NormalBlending){let O=new nt.ShaderMaterial({uniforms:w,transparent:!0,side:nt.DoubleSide,depthWrite:!1,forceSinglePass:!0,vertexShader:G+x,fragmentShader:G+b.replace(/END_COLOR/g,`
#include <colorspace_fragment>
`),blending:z}),ie=new nt.Mesh(u,O);return ie.renderOrder=F,ie.frustumCulled=!1,n.add(ie),ie}M(new nt.PlaneGeometry(7.7,6.34,[36,27,19,12][c],[58,41,27,16][c]),`
    varying vec2 coord;varying vec3 dir;
    void main(){
      vec3 p=position;
      float h=p.y*.36;
      float aperture=border(h);
      float voidDepth=smoothstep(.03,1.1,aperture-abs(p.x-axis(h)));
      p.z=.31*sin(p.y*1.6+t*.36)*wake-.09*p.x*p.x-.68*voidDepth*wake;
      coord=p.xy;
      dir=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-p;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,`
    varying vec2 coord;varying vec3 dir;
    ${is(t.lod)}
    float field(vec2 p){
      float a=0.;float gain=.49;
      for(int i=0;i<${[5,4,3,3][c]};i++){a+=gain*noise(p);p=rot(.68)*p*2.13+.73;gain*=.51;}
      return a;
    }
    void main(){
      vec2 p=coord;
      float h=p.y*.36;
      if(wake<=.001||abs(h)>1.294)discard;
      float edge=border(h);
      float x=p.x-axis(h);
      if(abs(x)>edge+.88+.23*amp)discard;
      float n=field(vec2(h*16.,seed+t*.81))-.5;
      float rough=step(styl,2.1)*.77+.09;
      float pixel=max(.0006,length(fwidth(p)));
      float fineGrain=(noise(p*54.+t)-.5)*(1.-smoothstep(.007,.032,pixel));
      float d=abs(x)-edge+rough*amp*(.31*n+.036*fineGrain);
      d=max(d,(abs(h)-1.)*3.);
      float aa=clamp(.63*fwidth(d),.0025,.052);
      if(d>.88)discard;
      vec3 iris=vec3(0.);
      if(d<.05&&realmCode>.5){
        vec2 view=dir.xy/max(abs(dir.z),1.);
        vec2 uv=vec2(x,p.y)*.48;
        // The rim acts as a curved lens. Its two sides refract the view in
        // opposite directions while stars retain depth farther inside.
        float lens=exp(-abs(d)*8.);
        uv.x+=.018*n+sign(x)*.056*lens;
        uv.y+=.023*lens*sin(h*27.+t*2.3+seed);
        iris=otherWorld(uv,view,t,base,accent,shine);
      }else if(d<.05){
        vec2 st=vec2(x,p.y*.68)*.59;
        vec2 offset=dir.xy/(.1+abs(dir.z));
        float r=length(st);
        float a=atan(st.y,st.x);
        vec2 lens=rot(.23*sin(t*.71)-1.4*r)*st/(r+.32);
        float whirl=field(3.9*lens+seed+t*.097)+.31*field(st*14.-t*.21);
        float cloud=pow(max(0.,whirl-.26),3.);
        iris=mix(base*.28,accent*.61,min(1.,cloud*2.3))*(.25+.75*smoothstep(.04,.67,r));
        iris+=shine*.51*pow(max(0.,whirl-.32),6.);
        // Several depth slices slide against the viewer, creating a distant star field.
        for(int i=0;i<${[5,4,3,2][c]};i++){
          float fi=float(i);
          float z=fract(fi*.2+t*(.046+.002*detail));
          vec2 uv=rot(.5*z+t*.068)*st*(8.+29.*(1.-z))+.34*offset*(1.-z)+fi*146.;
          float v=hash(floor(uv));
          float dotShape=length(fract(uv)-.5);
          iris+=mix(accent,shine,v)*step(.84,v)*smoothstep(.0,.32,z)*(1.-smoothstep(.73,1.,z))*exp(-dotShape*(20.+30.*v))*(2.+v*2.);
        }
        float drift=sin(a*4.+log(r+.05)*7.+whirl*7.+t*1.9);
        iris+=accent*.32*pow(max(0.,drift),7.)*cloud;
        iris+=shine*.16*exp(-49.*abs(r-.16+.04*whirl));
      }
      float flare=exp(-abs(d)*22.)+.13*exp(-abs(d)*5.);
      // A concave lip redirects oblique views toward the inner return.
      vec2 parallax=clamp(dir.xy/max(.53,abs(dir.z)),vec2(-1.7),vec2(1.7));
      float sideDepth=smoothstep(.05,.81,abs(h))+abs(n)*.42;
      float lip=abs(x-.24*parallax.x)-edge*.87+.065*sideDepth;
      float recess=smoothstep(-.19,.07,lip)*smoothstep(.0,.11,-d);
      iris=mix(iris,base*.087+.51*accent*pow(.24+abs(n),2.),.81*recess);
      iris+=shine*(.17+.77*abs(n))*exp(-abs(lip+.073)*57.)*recess;
      float intensity=clamp(.65+n*1.25,0.,1.4);
      float wires=smoothstep(.0,.65,abs(x))*exp(-abs(d-.085-.59*n)/(.009+aa))*(.012/(.012+aa));
      float edgeLight=exp(-abs(d)/(.0095+.74*aa))*(.018/(.018+aa));
      #if RIFT_DETAIL
        // Fine detached arcs travel along the fracture rather than flashing
        // independently. Their coverage falls away when viewed edge-on.
        if(styl<2.5&&abs(d)<.53){
          float drift=sign(x)*1.3*t+h*13.+seed;
          float curl=noise(vec2(drift,h*3.+t*.73));
          float split=abs(d-.13-.13*n+.065*sin(drift*2.+curl*4.));
          float silk=exp(-split/(.005+aa))*(.014/(.014+aa));
          wires+=silk*smoothstep(.19,.62,curl);
          flare+=.24*exp(-abs(d+.091+.056*(curl-.5))*31.)*curl;
        }
      #endif
      vec3 c=iris+accent*intensity*flare*4.4+shine*(edgeLight*4.1+wires*1.8);
      float glint=exp(-abs(p.y-.38*sin(seed+phase*6.)-.07)*42.)*exp(-abs(p.x)*1.25);
      c+=burst*shine*glint*3.6;
      c+=accent*.27*exp(-abs(d)*3.9)*intensity;
      float alpha=max(1.-smoothstep(-aa,.052+aa,d),min(1.,.56*exp(-4.*abs(d))+wires))+burst*glint;
      if(styl==3.){c=floor(c*4.)*.25+step(abs(d),.032)*shine;alpha=step(.24,alpha);}
      if(styl==2.)c=mix(c,floor(c*8.)*.125,.54);
      if(styl==1.)c=mix(c,vec3(dot(c,vec3(.22,.62,.16))),.26)*.72;
      gl_FragColor=vec4(c,clamp(alpha*smoothstep(0.,.26,wake),0.,1.)); END_COLOR
    }`,5);let v=t.seed??t.id,T=()=>(v=Math.imul(v,1664525)+1013904223>>>0)/4294967296;w.atlas=h(ga(T));function m(){let u=[16,12,8,6][c],x=new nt.InstancedBufferGeometry().copy(new nt.PlaneGeometry(2,2,d?6:3,[112,87,63,38][c])),b=new Float32Array(4*u);for(let F=0;F<u;F++)b.set([F%2?1:-1,Math.floor(F/2)/(u*.5),T(),T()],F*4);x.setAttribute("fold",new nt.InstancedBufferAttribute(b,4)),x.instanceCount=u,M(x,`
      attribute vec4 fold;
      varying vec3 samplePoint;
      varying vec4 ribbon;
      void main(){
        float stripe=fold.y,side=fold.x;
        float speed=.91+fold.z*.56;
        float progress=t*speed+stripe*6.283+fold.w;
        float y=position.y;
        float turn=progress+side*y*(3.74+1.23*fold.w);
        float envelope=max(.0,1.-y*y);
        float arc=.49+.46*sin(turn+.21*seed);
        float fan=(.14+stripe*1.36)*(.17+.86*arc);
        float lobe=sin(turn*1.7+stripe*11.);
        float d=fan+position.x*(.082+stripe*.31)+.088*lobe;
        float glimmer=noise(vec2(19.8*y+seed,progress+fold.w*4.));
        d+=.21*(glimmer-.5)*amp;
        float edge=border(y);
        float x=axis(y)+side*(edge+d*envelope*wake);
        float z=.31*sin(y*4.44+t*.36)*wake-.09*edge*edge;
        z+=envelope*(.24+stripe*1.92*cos(turn+.42*position.x)+.051*position.x);
        vec3 p=vec3(x,y/.36,z);
        ribbon=vec4(position.x,y,stripe,progress);
        samplePoint=p+vec3(3.21*fold.w,side*t*.71,seed);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,`
      ${_a}
      uniform sampler2D atlas;
      varying vec3 samplePoint;
      varying vec4 ribbon;
      void main(){
        float x=ribbon.x,y=ribbon.y,stripe=ribbon.z;
        float mass=billow(atlas,samplePoint*vec3(2.84,1.93,2.52));
        float flutter=slab(atlas,samplePoint*8.46+mass*.91);
        float d=x+.38*(mass-.5)+.19*(flutter-.5);
        float blur=clamp(.65*fwidth(d),.013,.44);
        float pulse=sin(y*11.+ribbon.w*2.+3.7*mass)*.5+.5;
        float twine=abs(d-.43+.17*sin(y*18.+ribbon.w+flutter));
        float hair=(exp(-twine/(.034+blur))+.61*exp(-abs(d+.49)/(.062+blur)))*(.074/(.074+blur));
        float spine=exp(-abs(d)/(.049+blur))*(.088/(.088+blur));
        float veil=exp(-3.9*d*d)*(.12+.37*mass);
        float fade=(1.-smoothstep(.58,.98,abs(y)))*(1.-smoothstep(.71,.99,abs(x)));
        fade*=smoothstep(.0,.42,wake)*(.29+.81*pulse)*(.47+.49*flutter);
        float alpha=fade*(.88*hair+spine+veil*.48)*(1.-.33*stripe);
        vec3 color=mix(accent,shine,clamp(.17+.79*spine+.79*hair+.21*flutter,0.,1.));
        color*=1.33+1.73*hair+.68*burst;
        gl_FragColor=vec4(color,clamp(alpha,0.,1.)); END_COLOR
      }`,7,nt.AdditiveBlending)}Gn(M,c,e),m();let A=M(new nt.PlaneGeometry(2,2),`
      varying vec2 uv0;
      void main(){
        uv0=position.xy;
        vec3 p=vec3(position.x*4.67,.031,position.y*3.48);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,`
      varying vec2 uv0;
      void main(){
        vec2 st=uv0;
        float reach=.41+.28*abs(sin(tilt));
        st.x*=.56/reach;
        float dust=noise(st*vec2(11.,23.)+seed);
        float ripple=noise(st*vec2(28.,93.)+2.41*dust+vec2(.0,.21*t));
        float d=length(st)+.076*(dust-.5);
        float ring=exp(-abs(d-.57-.041*sin(3.56*t)-.049*ripple)*72.);
        float centre=exp(-abs(st.x+.073*(dust-.5))*9.-abs(st.y)*3.1);
        float fade=(1.-smoothstep(.43,.94,length(uv0)))*smoothstep(.0,.49,wake);
        float energy=.51*centre+.21*ring+.32*exp(-d*3.);
        vec3 spill=mix(accent,shine,ripple*ripple*.92);
        gl_FragColor=vec4(spill*(.74+.61*burst),energy*fade*(.43+.82*ripple)); END_COLOR
      }`,2,nt.AdditiveBlending);s.add(A);function S(u){let x=Math.max(1,Math.floor((u?74:1250)*(t.density??1)*(t.quality==="eco"?.49:1))),b=new nt.InstancedBufferGeometry().copy(u?new nt.OctahedronGeometry(1):new nt.PlaneGeometry(2,2));b.setAttribute("props",new nt.InstancedBufferAttribute(Float32Array.from({length:4*x},T),4)),b.instanceCount=x,M(b,`
      attribute vec4 props;
      varying vec3 uvw; varying float opacity,intensity;
      void main(){
        float age=fract(props.x+t*(.15+.12*props.z));
        float y=(props.y-.5)*1.93+(age-.5)*.49;
        float side=sign(props.w-.5);
        float expansion=max(0.,sin(age*pi));
        float x=border(y)*side+axis(y);
        float lift=expansion*(.11+1.6*props.z+.21*wind.x*side);
        float z=(sin(props.y*129.+t*2.)+.057*wind.y)*expansion;
        float orbit=age*3.42+props.y*7.11;
        lift+=.52*props.w*expansion;
        z+=1.46*cos(orbit)*expansion*props.z;
        vec3 p=vec3(x+side*lift*wake,2.67*y,z);
        float size=${u?".043+.19*props.z*props.w":".006+.015*props.z"};
        vec3 vert=position*vec3(.44+.39*props.y,${u?"1.02+.65*props.z":"3.8"},.34)*size*expansion*wake;
        vert.x+=(props.y-.5)*.49*vert.y;
        vert.xy=rot(t*(1.+props.x)+props.z*96.)*vert.xy;
        vert.yz=rot(t*3.4+props.w*20.)*vert.yz;
        opacity=expansion*smoothstep(.0,.34,wake);
        intensity=props.x+normal.y*.26+.12*sin(t*4.+props.w*80.);
        uvw=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p+vert,1.);
      }`,`
      varying vec3 uvw;varying float opacity,intensity;
      void main(){
        float split=abs(max(max(abs(uvw.z),abs(uvw.x)),abs(uvw.y)));
        float glimmer=pow(max(.0,sin(intensity*19.+t)),21.);
        vec3 c=${u?"mix(base*.14,accent*.26,clamp(intensity,0.,1.))+shine*(glimmer*.88+.32*smoothstep(.67,.87,split))":"mix(accent,shine,clamp(intensity,0.,1.))*2.2"};
        ${u&&d?`
          vec3 q=abs(uvw);
          float seam=min(q.x,min(q.y,q.z));
          float aa=clamp(fwidth(seam),.007,.16);
          float facet=(1.-smoothstep(.0,.05+aa,seam))*(.04/(.04+aa));
          float glint=exp(-19.*abs(uvw.y+uvw.z*.34+sin(t*2.6+intensity*4.)));
          c+=mix(accent,shine,.4)*(facet+.48*glint);
        `:""}
        gl_FragColor=vec4(c,opacity*${u?"1.":"(1.-smoothstep(.1,1.,length(uvw.xy)))"});END_COLOR
      }`,u?8:9,u?nt.NormalBlending:nt.AdditiveBlending)}S(!0),S(!1);let k=(u,x,b)=>nt.MathUtils.smoothstep(u,x,b);return(u,x=0,b=0)=>{let F=u/t.duration,z=u,O=o?1:k(F,.022,.28)*(1-k(F,.75,.995));w.t.value=z,w.wind.value.set(x,b),w.phase.value=F,w.wake.value=O*(.935+.065*Math.sin(z*2.6)+(e===3?.27*Math.sin(F*27):0)),w.burst.value=o?.3:Math.exp(-Math.abs(F-.255)*30)+Math.exp(-Math.abs(F-.83)*28),n.rotation.y=.27*Math.sin(z*.66)+.07*x}}import*as wa from"three";var Un={0:[3,100,10,`
    float h=.76+1.36*j+.13*sin(t*1.58+j);
    float phi=x*tau+.48*t;
    vec2 polar=radial(phi);
    float arc=sin(phi+2.1*j);
    float size=.046+.033*pow(.5+.5*cos(phi*12.+j),5.);
    vec2 tube=radial(tau*y)*size;
    p=vec3(polar.x*(1.79-.23*j+tube.x),h+arc*.24+tube.y,polar.y*(1.79-.23*j+tube.x));
    ornament=pow(.5+.5*cos(phi*12.+j),15.);
  `],1:[12,36,9,`
    float curl=ang+.39*t+x*x*(1.13+.25*sin(ang+t));
    vec2 section=radial(y*tau);
    float breadth=.22*sin(pi*pow(x,.56))*(1.14-.62*x);
    vec2 reach=radial(curl)*(1.73+.24*d-.63*sin(x*pi)+x*x*.41+section.x*breadth);
    reach+=radial(curl+pi*.5)*section.y*breadth*.62;
    p=vec3(reach.x,.13+x*(3.45+1.53*a+.31*cos(t*3.47+ang)),reach.y);
    ornament=exp(-19.*abs(section.x))+.36*pow(x,3.);
  `],2:[3,90,8,`
    float phi=ang+4.18*x+t*2.93;
    float tube=.09*(.3+.7*sin(x*pi));
    vec2 section=radial(tau*y)*tube;
    vec2 reach=radial(phi)*(1.94-.54*x+.18*sin(3.*phi)+section.x);
    p=vec3(reach.x,.34+2.86*x+.23*sin(phi-1.59*t)+section.y,reach.y);
    ornament=.29+.58*pow(.5+.5*cos(15.*x+1.34*t),6.);
  `],3:[12,24,12,`
    float orbit=ang+t*.215;
    float v=.23+.77*x;
    vec2 section=radial(y*tau);
    float s=.55*pow(max(0.,sin(pi*x)),.73);
    vec2 corner=vec2(2.74*v,.113*sin(x*pi)+section.x*s*.77);
    vec2 reach=rot(orbit)*corner;
    p=vec3(reach,.27+sin(pi*x)*.52+section.y*s*.8);
    p.yz=rot(.18)*p.yz;
    p.y+=2.99;
    ornament=pow(.5+.5*cos(y*tau*4.),19.)+.74*pow(x,4.);
  `],4:[18,32,14,`
    float tier=step(10.,j);
    float phi=j*2.39996323+.38*t;
    float bloom=.5+.5*sin(t*1.97+ang*.67);
    float span=mix(2.69,1.37,tier);
    float bend=(.46+.47*bloom)*x;
    float shape=pow(max(0.,sin(pi*x)),.65);
    vec2 section=radial(y*tau);
    float fold=section.x*section.x;
    float w=shape*(.98-.37*tier)*section.x;
    float reach=.22+span*(.61+.39*bloom)*sin(bend*1.9)+shape*(section.y*.095-fold*.34);
    vec2 q=radial(phi)*reach+radial(phi+1.5708)*w;
    p=vec3(q.x,.09+(2.43+1.69*tier)*x*(1.-.41*bloom)+shape*.22+fold*.23*shape,q.y);
    p.xz+=wind*(.057*x*x);
    ornament=exp(-17.*abs(section.x))+.84*pow(fold,6.);
  `],6:[3,82,9,`
    float phi=ang+x*tau+t*.37;
    vec2 section=radial(tau*y);
    float radius=2.14+.078*section.x;
    p=vec3(radius*cos(phi),.116*section.y,radius*sin(phi));
    p.xy=rot((j-1.)*.89)*p.xy;
    p.xz=rot(t*.41)*p.xz;
    p.y+=2.19;
    ornament=step(.51,fract(phi*5.73))*(.21+.53*pow(section.x*section.x,4.));
  `],7:[3,83,9,`
    float phi=ang+x*tau+t*1.17;
    vec2 section=radial(tau*y)*(.12+.046*sin(8.*phi));
    float radius=1.89+.19*sin(t+j)+section.x;
    p=vec3(radius*cos(phi),section.y,radius*sin(phi));
    p.xy=rot(.52+j*.81+sin(t*.72)*.43)*p.xy;
    p.xz=rot(t*.51)*p.xz;
    p.y+=2.63;
    ornament=.17+.68*pow(.5+.5*cos(phi*9.),8.);
  `],9:[16,24,8,`
    float phi=j*2.39996323+t*.12;
    float reveal=smoothstep(.04+.14*a,.35+.19*a,phase);
    vec2 section=radial(y*tau);
    float weight=min(1.,x*7.)*(1.-.35*x)*(1.-smoothstep(.59,.999,x));
    float width=weight*(.4+.22*d);
    float radius=.59+.51*a+x*(1.75-.81*a);
    vec2 v=radial(phi)*(radius+width*section.x)+radial(phi+pi*.5)*width*section.y;
    p=vec3(v.x,.066+x*(2.08+2.61*d)*reveal,v.y);
    p.xz*=.71+.29*reveal;
    ornament=pow(.5+.5*cos(y*tau*8.),12.)+.53*pow(x,3.);
  `],10:[9,17,14,`
    float phi=ang+.47*t;
    float v=2.*y-1.;
    float width=(.47+.19*sqrt(y))*smoothstep(-.08,.27,y);
    float bow=sin(x*pi);
    float radius=2.19+.23*bow-.17*v*v;
    float u=2.*x-1.;
    vec2 q=radial(phi)*radius+radial(phi+1.570796)*u*width;
    p=vec3(q.x,1.96+.19*cos(phi*3.)+v*1.01+.23*bow*y*y,q.y);
    ornament=exp(-26.*abs(abs(u)-.88))+exp(-21.*abs(abs(v)-.88));
    ornament+=exp(-22.*abs(abs(u)+abs(v)*1.36-.61));
    ornament+=.68*exp(-21.*abs(u))+.9*exp(-19.*(u*u+v*v));
  `],11:[2,138,10,`
    float phi=1.64*tau*x+t*1.38+ang;
    vec2 section=radial(tau*y)*(.18*sin(x*pi));
    vec2 q=radial(phi)*(.5+1.08*sin(x*pi)+section.x);
    p=vec3(q.x,.09+x*4.68+section.y,q.y);
    ornament=.11+.55*pow(.5+.5*sin(x*39.+t*4.),8.);
  `],12:[28,24,9,`
    float side=mod(j,2.)<.5?-1.:1.;
    float k=(floor(j*.5)+.5)/14.;
    vec2 section=radial(tau*y);
    float beam=.084*pow(max(0.,sin(x*pi)),.68);
    float arc=sin(k*pi);
    p.x=(k-.5)*(4.15+x*1.72)+section.x*beam;
    p.y=2.84+side*arc*(1.02+x*(.47+.51*a))+.16*sin(x*4.1+t*.48+k*4.)*x;
    p.z=arc*(.49+.36*sin(pi*x)+section.y*beam)+x*x*(.2+.49*a);
    ornament=exp(-17.*abs(section.x))+.68*pow(x,3.);
  `],13:[6,68,10,`
    float ring=floor(j*.5);
    float corner=x*4.;
    float a0=floor(corner)*pi*.5;
    float phi=(mod(j,2.)<.5?1.:-1.)*t*.58+ang;
    vec2 section=radial(tau*y);
    float span=1.1+.53*ring+.088*section.x;
    p.xy=rot(phi)*mix(radial(a0),radial(a0+pi*.5),fract(corner))*span;
    p.z=(j-2.5)*.51+.067*section.y;
    p.yz=rot(.26*sin(.57*t+ang))*p.yz;
    p.y+=2.64;
    ornament=pow(.5+.5*cos(x*tau*12.),12.);
  `],14:[6,70,9,`
    float phi=ang+x*x*6.67+t*.67;
    vec2 section=radial(tau*y);
    float tube=(.012+.14*x)*sin(pi*x);
    vec2 q=radial(phi)*(2.21*(1.-x)+.46*sin(x*3.13)+section.x*tube);
    q+=radial(29.*x+ang+t)*.12*(1.-x);
    p=vec3(q.x,.029+2.22*x+.18*sin(t*1.8*x+ang)+tube*section.y,q.y);
    ornament=smoothstep(.59,.91,sin(17.*x-4.*t));
  `]};function Wn(s,t,e,a=0){if(!Un[e])return;let[o,l,f,p]=Un[e],c=[1,.77,.55,.39][a]??1,d=Math.max(8,Math.round(l*c/4)*4),n=e===9?8:Math.max(5,Math.round(f*c)),h=new wa.InstancedBufferGeometry().copy(new wa.PlaneGeometry(1,1,d,n));h.instanceCount=o;let w=e===10,G=new wa.ShaderMaterial({uniforms:t,transparent:!0,side:wa.DoubleSide,forceSinglePass:!0,depthWrite:!w&&e!==4,blending:wa.NormalBlending,vertexShader:`
      uniform float tempo,launch,phase,seedPhase;
      uniform vec2 wind;
      varying vec3 space,local;
      varying vec4 band;
      const float pi=3.14159265359,tau=6.28318530718;
      vec2 radial(float a){return vec2(cos(a),sin(a));}
      mat2 rot(float a){vec2 cs=radial(a);return mat2(cs.x,cs.y,-cs.y,cs.x);}
      void main(){
        float x=uv.x,y=uv.y,j=float(gl_InstanceID),ang=tau*j/${o}.;
        float a=fract(j*.381966+seedPhase),d=fract(j*.732051+.33*seedPhase);
        float t=tempo,ornament=0.;
        vec3 p;
        ${p}
        local=p;
        p*=vec3(launch,.32+.68*launch,launch);
        space=(modelViewMatrix*vec4(p,1.)).xyz;
        band=vec4(uv,ornament,ang);
        gl_Position=projectionMatrix*vec4(space,1.);
      }`,fragmentShader:`
      uniform vec3 ink,mid,tip;
      uniform float tempo,release,style,gain,seedPhase;
      varying vec3 space,local;
      varying vec4 band;
      void main(){
        vec3 n=normalize(cross(dFdx(space),dFdy(space))+vec3(.0000001));
        vec3 viewDir=normalize(-space);
        n*=sign(dot(viewDir,n));
        float r=clamp(dot(viewDir,n),0.,1.);
        float fresnel=pow(1.-r,2.7);
        vec3 h=normalize(viewDir+vec3(-.57,.79,.22));
        float anis=pow(max(.0,dot(n,h)),26.);
        float sheen=pow(max(.0,dot(n,h)),6.);
        float key=clamp(dot(n,normalize(vec3(.39,.75,.49))),0.,1.);
        vec3 d=reflect(-viewDir,n);
        float sun=pow(.5+.5*sin(d.y*11.+d.z*3.+.54*tempo),8.);
        float gleam=smoothstep(-.41,.63,d.y);
        vec2 st=band.xy;
        float x=st.x,y=st.y;
        float lobe=sin(x*21.+tempo*2.47+band.w);
        float trace=.5+.5*sin(x*5.4-tempo*2.23+band.w);
        float m=.074+.34*key+.17*gleam+.067*lobe;
        float ridge=band.z;
        ${e===9?`
        float cut=fract(8.*y);
        float a=abs(cut-.5);
        ridge=.038+smoothstep(.43,.51,a)+.18*pow(x,3.);
        float muscle=sin(local.x*7.7+local.y*9.+local.z*5.+sin(x*13.7));
        float fault=exp(-abs(muscle)*11.);
        ridge+=fault*.46;
        `:e===4?`
        float leaf=cos(y*6.2831853);
        float vein=abs(fract(x*9.1-abs(leaf)*1.29)-.5);
        ridge=exp(-abs(leaf)*32.)+.41*exp(-vein*19.)+.91*pow(abs(leaf),15.);
        `:w?`
        vec2 uv=2.*st-1.;
        float edge=max(abs(uv.x),abs(uv.y));
        float crest=abs(uv.x)+abs(uv.y)*.71;
        ridge=exp(-abs(edge-.91)*41.)+.29*exp(-abs(edge-.76)*47.);
        ridge+=.84*exp(-abs(crest-.53)*42.)+.36*exp(-abs(crest-.39)*42.);
        ridge+=.71*exp(-abs(uv.x)*31.)+1.12*exp(-52.*dot(uv,uv));
        `:""}
        vec3 c=mix(ink*.084,mid*.36,clamp(m,0.,1.));
        c*=.31+.64*trace;
        c+=mix(mid,tip,.22)*(fresnel*.49+.21*sheen+.18*sun);
        c+=mix(mid,tip,.61)*(1.27*anis+.12*gleam*sun+.64*ridge)*(.32+.68*trace);
        c+=tip*pow(trace,39.)*.29;
        ${e===9?`
        float vein=abs(sin(local.y*3.1+local.x*2.7+.3*sin(7.*local.z+local.x*9.)));
        float facet=fract(8.*y);
        float spectral=pow(.5+.5*dot(n,normalize(vec3(.71,.34,-.4))),2.);
        c=mix(c,ink*.071,clamp((1.-spectral)*.69+.14*facet,0.,1.));
        c+=mix(mid,tip,.32)*exp(-17.*vein)*.45;
        c+=tip*pow(1.-facet,21.)*(.23+.61*trace);
        c+=tip*pow(x,5.)*1.11;
        `:e===3?`
        float hot=pow(.5+.5*cos(y*6.2831853*5.+sin(x*4.)),12.);
        c=mix(c,ink*.06,.51-.37*hot);
        c+=tip*(.33*hot+exp(-26.*abs(x-.71))*.41);
        `:w?`
        float polish=pow(.5+.5*sin(local.z*16.+tempo+local.y),4.);
        c=mix(c,ink*.035,.59-.11*polish);
        c+=mix(mid,tip,.73)*(.69+.49*polish)*ridge;
        `:""}
        c*=.98+.24*release;
        float alpha=(.73+.22*key+.17*fresnel)*gain;
        ${e===4?"alpha*=.46+.38*ridge;":""}
        ${w?"alpha*=1.12+.16*ridge;":""}
        if(style>2.5)c=floor(c*4.+.39)*.25;
        if(style==1.)c*=.71;
        if(alpha<.012)discard;
        gl_FragColor=vec4(max(c,vec3(0.)),min(1.,alpha));
        #include <colorspace_fragment>
      }`}),M=new wa.Mesh(h,G);M.renderOrder=6,M.frustumCulled=!1,M.name="Empower \xB7 sculpted shell",s.add(M)}import*as It from"three";import*as Ta from"three";function En(s,t,e=0){let a=e<2?24:12,o=[],l=[],f=[];function p(T,m,A,S){let k=o.length/3;for(let u=0;u<=T;u++)for(let x=0;x<=m;x++){let b=u/T,F=x/m,[z,O,ie,ae=0]=S(b,F*2*Math.PI,u,x);if(o.push(z,O,ie),f.push(b,F,A,ae),u===T||x===m)continue;let N=k+u*(m+1)+x;l.push(N,N+1,N+m+1,N+1,N+m+2,N+m+1)}}function c(T,m){p(T.length-1,a,m,(A,S,k)=>{let[u,x]=T[k];return[x*Math.cos(S),u,x*Math.sin(S),0]})}c([[.046,.01],[.139,.166],[.237,.139],[.292,.093],[.315,.096]],2),c([[.27,.086],[.304,.095],[.463,.089],[.712,.082],[.963,.107],[1.08,.111]],1);for(let[T,m]of[[.244,.134],[.312,.114],[.368,.111],[.894,.109],[.954,.119],[1.029,.146]])c([[T-.032,m*.77],[T-.016,m],[T+.013,m],[T+.028,m*.79]],2);p(a*7,6,2,(T,m)=>{let A=2*Math.PI*7*T,S=.093+.009*Math.cos(2*Math.PI*T)+.009*Math.cos(m);return[Math.cos(A)*S,.37+.53*T+.009*Math.sin(m),Math.sin(A)*S]});let d=[[1.24,.177],[1.49,.332],[1.62,.341],[1.73,.269],[2.22,.228],[3.89,.148],[4.43,.101],[4.86,.003]],n=[[0,.68],[.14,.72],[.28,1],[.46,.92],[.79,.49],[.93,.27],[1,0]],h=n.length-1;p(d.length-1,4*h,0,(T,m,A,S)=>{let k=Math.floor(S/h),u=S%h,[x,b]=n[k%2?u:h-u],[F,z]=d[A];return[x*z*Math.sign(Math.cos(m)),F,b*Math.sign(Math.sin(m))*(.12-.06*T)*Math.min(1,z*24),x]});for(let T of[-1,1]){for(let m of[0,1])p(a,a/2,2,(A,S)=>{let k=m?.81:.39,u=m?.7:1.04,x=(m?.084:.143)*(1-A**1.3)*(.83+.27*Math.cos(6.7*A)),b=Math.sin(S)*x;return[T*(u*A-.56*A*b),1.25+.094*m+.21*Math.sin(Math.PI*A*1.72)+k*A*A+b,x*Math.cos(S)+m*.087*(1-A),Math.abs(Math.sin(S))]});for(let m=0;m<3;m++){let A=[.36,.259,.175][m];p(4,16,m===2?3:2,(S,k)=>{let u=[.012,.81,1,.81,.012][Math.round(4*S)],x=A*u*(.81+.19*Math.cos(k*4));return[Math.cos(k)*x,1.306+Math.sin(k)*x*1.41,T*(.09+m*.061+S*.104),u]})}}let w=new Ta.BufferGeometry;w.setAttribute("position",new Ta.Float32BufferAttribute(o,3)),w.setAttribute("finish",new Ta.Float32BufferAttribute(f,4)),w.setIndex(l),w.computeVertexNormals();let G=`
    uniform vec3 ink,mid,tip;
    uniform float tempo,gain,launch,style,release;
    varying vec4 metal;
    varying vec3 localPos,facing,view;
  `,M=new Ta.ShaderMaterial({uniforms:t,transparent:!0,side:Ta.DoubleSide,depthWrite:!0,forceSinglePass:!0,vertexShader:G+`
      attribute vec4 finish;
      void main(){
        float phi=.67*sin(tempo*1.49+.46)+.41*(1.-launch);
        float c=cos(phi),s=sin(phi);
        mat2 turn=mat2(c,s,-s,c);
        vec3 p=position;
        p.xz=turn*p.xz;
        p.y+=.21+.068*cos(tempo*2.7);
        p*=.39+.61*launch;
        metal=finish;
        localPos=position;
        vec3 n=normal;
        n.xz=turn*n.xz;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        facing=normalMatrix*n;view=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,fragmentShader:G+`
      float stroke(float d,float w){
        float aa=clamp(.65*fwidth(d),.001,.041);
        return (1.-smoothstep(w-aa,w+aa,abs(d)))*min(1.,1.4*w/aa);
      }
      void main(){
        vec3 N=normalize(facing+vec3(.00001)),V=normalize(view);
        if(dot(N,V)<0.)N=-N;
        vec3 R=reflect(-V,N);
        float horizon=smoothstep(-.19,.51,R.y);
        float rim=pow(1.-clamp(dot(N,V),.0,1.),2.);
        float key=pow(max(0.,dot(R,normalize(vec3(-.72,.42,.49)))),21.);
        float band=exp(-19.*abs(R.y+.41*R.x-.36))+.34*exp(-41.*abs(R.y+.26));
        float y=localPos.y;
        float glint=exp(-12.*abs(y-5.73*fract(tempo*.46)+.71*localPos.x));
        float reveal=launch*5.26-y;
        if(reveal<-.21)discard;
        float shine=.13+.63*horizon+.51*rim+.77*band+1.36*key;
        vec3 col;
        if(metal.z<.5){
          float x=metal.w;
          float bevel=smoothstep(.71,.91,x);
          float seam=stroke(x-.31,.026);
          float line=stroke(x,.044);
          float cycle=fract(y*2.76);
          float glyph=stroke(abs(cycle-.5)+x*1.17-.212,.031);
          float symbols=(line*.53+glyph)*smoothstep(1.69,1.96,y)*(1.-smoothstep(3.41,4.1,y));
          vec3 steel=mix(ink*.22,vec3(.51,.56,.63)+.11*mid,shine);
          col=mix(steel,ink*.06+mid*.06,1.-smoothstep(.19,.28,x));
          col+=mid*(.28+seam*1.11)+tip*(1.97*bevel+symbols*2.2+glint*1.91);
          col*=.82+.18*cos(22.*x);
        }else if(metal.z<1.5){
          col=ink*.058+vec3(.019,.011,.008)*shine;
        }else if(metal.z<2.5){
          col=mix(ink*.28,mid*.83,shine)+tip*(.4*shine*shine+glint);
        }else{
          float cuts=.5+.5*cos(50.27*metal.y);
          col=mix(mid,tip,smoothstep(.23,.76,cuts*.38+shine))*(1.24+release);
        }
        col+=tip*exp(-abs(reveal)*16.)*4.;
        if(style>2.5)col=floor(col*5.+.4)*.2;
        gl_FragColor=vec4(col,gain*smoothstep(-.2,.02,reveal));
        #include <colorspace_fragment>
      }`}),v=new Ta.Mesh(w,M);v.name="Nasycenie \xB7 inkrustowana klinga",v.frustumCulled=!1,v.renderOrder=8,s.add(v)}function On(s,t){let e=Number.isInteger(t.variant)?t.variant:t.id-2581,a=Math.floor(e/8),o=e%8,l=(...N)=>N.includes(a),f=t.style==="cinematic",p=t.style==="natural",c=t.style==="toon",d=t.style==="stylized",n=Math.max(.08,t.duration||3),h=[1,.84,.59,.41][t.lod]??1,w=Math.max(.15,Math.min(2.2,t.density??1)),G=N=>Number(N).toFixed(4),M=((t.seed??t.id)^Math.imul(e+19,16199))>>>0,v=()=>(M=Math.imul(M,1664525)+1013904223>>>0)/4294967296,T=N=>({value:N}),[m,A,S]=t.colors.map(N=>T(new It.Color(N))),k={ink:m,mid:A,tip:S,wind:T(new It.Vector2),tempo:T(0),phase:T(.4),gain:T(1),launch:T(1),style:T(f?0:p?1:d?2:3),force:T(t.turbulence??1),element:T(o),seedPhase:T(v()*6.28),release:T(0)},u=`
    uniform vec3 ink,mid,tip;
    uniform vec2 wind;
    uniform float tempo,phase,gain,launch,style,force,element,seedPhase,release;
    const float tau=6.28318530718;
    const float pi=3.14159265359;
    varying vec4 life,coord;
    float sat(float x){return clamp(x,0.,1.);}
    vec2 polar(float a){return vec2(cos(a),sin(a));}
    mat2 roll(float v){vec2 s=polar(v);return mat2(s.x,s.y,-s.y,s.x);}
    float hash(float p){return fract(sin(p*31.73+1.79)*37453.825);}
    float random2(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
    float air(vec2 q){
      vec2 i=floor(q),p=fract(q);p=p*p*(3.-2.*p);
      return mix(mix(random2(i),random2(i+vec2(1.,0.)),p.x),
        mix(random2(i+vec2(.0,1.)),random2(i+vec2(1.)),p.x),p.y);
    }
    vec3 ramp(float x){
      float a=sat(x);
      return mix(mix(ink,mid,smoothstep(.02,.57,a)),tip,smoothstep(.53,1.08,a));
    }
  `;function x(N,W,U,E,oe,{divisions:X=1,add:R=!0,sphere:Z=!1}={}){let D=new It.InstancedBufferGeometry().copy(Z?new It.SphereGeometry(1,Math.ceil(72*h),Math.ceil(48*h)):new It.PlaneGeometry(2,2,X,1));W=Math.max(1,Math.round(W)),D.instanceCount=W;let _=new Float32Array(W*4),B=new Float32Array(W*4);for(let C=0;C<W;C++)_.set([v(),v(),v(),v()],C*4),B.set([v(),v(),C/W,C],C*4);D.setAttribute("jitter",new It.InstancedBufferAttribute(_,4)),D.setAttribute("samples",new It.InstancedBufferAttribute(B,4));let i=new It.ShaderMaterial({uniforms:k,transparent:!0,side:Z?It.FrontSide:It.DoubleSide,depthWrite:!1,forceSinglePass:!0,blending:R&&!c?It.AdditiveBlending:It.NormalBlending,vertexShader:u+`
        attribute vec4 jitter,samples;
        void main(){
          float t=tempo,a=jitter.x,b=jitter.y,c=jitter.z,d=jitter.w;
          float e=samples.x,f=samples.y,i=samples.z,j=samples.w;
          float u=uv.x,w=position.y;
          float delta=tau*i,point=phase;
          float zoom=length(modelViewMatrix[0].xyz);
          vec3 pos=vec3(0.);
          vec2 offset=vec2(0.);
          coord=vec4(position.xy,a,b);
          life=vec4(1.,u,w,d);
          ${E}
          vec4 mv=modelViewMatrix*vec4(pos,1.);
          mv.xy+=offset*zoom;
          gl_Position=projectionMatrix*mv;
        }`,fragmentShader:u+`
        float stroke(float x,float width){float aa=max(fwidth(x)*.62,.00045);return 1.-smoothstep(width-aa,width+aa,abs(x));}
        void main(){
          float t=tempo,alpha=0.;
          vec2 q=coord.xy;
          vec3 col=vec3(0.);
          ${oe}
          alpha=sat(alpha*life.x*gain);
          if(alpha<.001)discard;
          if(style==3.){
            alpha=mix(alpha,floor(alpha*5.+.45)*.2,smoothstep(.06,.22,alpha));
            col=mix(ink,floor(col*5.+.56)*.2,.95);
          }
          if(style==1.){
            col=mix(col,vec3(dot(col,vec3(.27,.62,.11))),.23);
            col*=.67;
          }
          gl_FragColor=vec4(max(col,vec3(0.)),alpha);
          #include <colorspace_fragment>
        }`}),r=new It.Mesh(D,i);r.frustumCulled=!1,r.renderOrder=U,r.name="Wzmocnienie \xB7 "+N,s.add(r)}let b=[6,5,3,8,8,4,6,3,12,7,9,2,16,8,5][a],F=[2.19,2.62,2.41,2.99,2.1,2.15,2.57,2.38,2.91,2.94,2.37,2.22,2.12,2.23,2.63][a];x("seal",1,3,`
    float reach=.22+.78*launch;
    pos=vec3(position.x,0.,position.y)*${G(F)}*reach;
    pos.y=.042;
    ${l(3)?"pos.yz=roll(-1.33)*pos.yz;pos.y+=2.99;":""}
    ${l(13)?"pos.yz=roll(-1.49)*pos.yz;pos.y+=2.64;":""}
    ${l(12)?"pos.yz=roll(-1.56)*pos.yz;pos.y+=2.84;":""}
  `,`
    float r=length(q);
    if(r>1.)discard;
    float a=atan(q.y,q.x);
    float sides=${G(b)};
    float x=(a+.21*t)/tau*sides;
    float sector=(fract(x+.5)-.5)*tau/sides;
    vec2 square=roll(-sector)*vec2(r,0.);
    float ring=stroke(r-.89,.0041)+.67*stroke(r-.916,.0023)+.79*stroke(r-.734,.0046);
    float stars=stroke(square.x-.641,.0045);
    float gate=step(.24,fract((a-.34*t)/tau*sides));
    float orbit=stroke(r-.58,.0053)*gate;
    float cut=stroke(abs(square.y)+abs(square.x-.778)-.098,.0041);
    float tick=stroke(fract(x*9.+.5)-.5,.059)*step(.81,r)*step(r,.864);
    float halo=exp(-19.*abs(r-.79));
    float pulse=exp(-29.*abs(r-fract(t*.57)));
    float energy=(ring+orbit*.73+cut+tick*.56+stars*.59)*(1.-smoothstep(.93,.99,r));
    if(style==3.)energy=1.38*(stroke(r-.81,.019)+stroke(square.x-.64,.014)+cut);
    if(style==1.)energy*=.41;
    alpha=.76*energy+.26*halo+.14*pulse+.19*exp(-r*r*5.);
    alpha*=${l(3,12,13)?".55":".88"};
    col=ramp(.31+.61*energy)*(.68+energy*.63+release);
  `);let z=[`float band=floor(j/3.);
      float phi=tau*x+delta+t*.48;
      p.xz=polar(phi)*(1.77-.22*band);
      p.y=.81+band*1.38+.17*sin(t*2.48+band);
      p.y+=.23*sin(phi+band*2.1);
      width=.069+.019*band;`,`float u0=fract(t*.61+a);
      float phi=delta+x*.84+.22*t;
      p.xz=polar(phi)*(.41+1.83*(1.-x)*(1.-x)+.18*b);
      p.y=.082+x*(3.52+1.76*d);
      p.xz+=polar(11.*x+delta+t*2.)*x*.14*force;
      width=(.42+.41*c)*pow(1.-x,.64)*(.75+.25*cos(6.52*t+delta));`,`float phi=delta+4.18*x+t*2.93;
      p.xz=polar(phi)*(1.93-.54*x+.18*sin(3.*phi));
      p.y=.13+2.86*x+.39*b;
      p.y+=.23*sin(phi-t*1.59);
      width=.18+.24*b;`,`float angle=delta+t*.21;
      p=vec3(roll(angle)*vec2(.46+1.97*x,.36*sin(x*pi)),.08*sin(x*tau));
      p.y+=2.99;
      width=.21+.08*b;`,null,`float phi=x*7.58+t*1.42+delta;
      p.xz=polar(phi)*(.46+.74*sin(x*pi));
      p.y=.16+4.62*x;
      width=.041+.052*d;`,`float phi=delta+x*tau+t*.37;
      p.xz=polar(phi)*2.12;
      p.y=.0;
      p.xy=roll((j-1.)*.89)*p.xy;
      p.xz=roll(t*.41)*p.xz;
      p.y+=2.19;
      width=.067;`,`float phi=delta+x*tau+t*1.17;
      p.xz=polar(phi)*(1.88+.23*sin(t+j));
      p.y=.0;
      p.xy=roll(j*.78+sin(t*.72)*.43)*p.xy;
      p.xz=roll(.51*t)*p.xz;
      p.y+=2.63;
      width=.053+.098*d;`,`float side=mod(j,2.)<.5?-1.:1.;
      float row=floor(j*.5);
      float layer=row<13.?0.:row<23.?1.:2.;
      float k=row<13.?row/12.:row<23.?(row-13.)/9.:(row-23.)/5.;
      float span=1.-.245*layer;
      float unfurl=smoothstep(.09*k,.46+.09*k,phase);
      float fall=.25+.75*unfurl;
      float edge=(1.68+2.49*pow(k,.81)+.13*d)*span;
      float plume=(.56+.61*k)*sin(x*pi);
      float arc=sin(k*pi*.89);
      float start=1.77+1.62*arc+.88*k+.24*layer;
      p.x=side*((.078+(.56+.58*k)*arc)+edge*x*fall-.52*x*x*(1.-k));
      p.y=start+plume*(.55+.28*layer)+x*(-1.38+2.43*k)*span;
      p.y-=.53*sin(pi*x)*(.56-k);
      p.y+=.46*sin(2.4*t+k*2.6+.58*layer)*x*x;
      p.z=-.49*x*x+.59*sin(k*2.31)+.17*layer+.36*cos(2.3*t)*x;
      p.z+=.45*layer*(1.-x)-.31*k;
      width=(.28+.18*k)*span*(1.-.43*x);`,null,null,`float phi=tau*1.64*x+t*1.38+floor(j*.5)*pi;
      p.xz=polar(phi)*(.47+1.08*sin(pi*x)+.12*mod(j,2.));
      p.y=.096+4.68*x;
      width=.21;`,`float signY=mod(j,2.)<.5?-1.:1.;
      p.x=(x-.5)*4.85;
      p.y=2.84+signY*sin(pi*x)*(1.08+.17*floor(j*.5));
      p.z=.39*sin(pi*x);
      width=.12+.08*b;`,`float v=4.*x;
      float layer=floor(j/2.)+1.;
      p.xy=roll(t*(mod(j,2.)<.5?1.:-1.)*.61+delta)*mix(polar(floor(v)*pi*.5),polar((floor(v)+1.)*pi*.5),fract(v))*(.36+.41*layer);
      p.y+=2.64;
      p.z=.13*cos(4.*tau*x)+.19*layer;
      width=.071;`,`float phi=delta+x*x*6.67+t*.67;
      p.xz=polar(phi)*(2.21*(1.-x)+.46*sin(x*3.13));
      p.xz+=polar(29.*x+delta+t)*.12*(1.-x);
      p.y=.029+2.22*x+.18*sin(t*1.8*x+delta);
      width=.083+.12*d;`],O=[9,14,7,16,13,3,3,5,58,12,10,4,4,8,15][a];if(Wn(s,k,a,t.lod),z[a]&&x("pasma",O,7,`
    vec3 p=vec3(0.),prevPoint=vec3(0.);
    float width=.11;
    for(int ph=0;ph<2;ph++){
      float x=ph==0?max(0.,u-.003):min(1.,u+.003);
      p=vec3(0.);
      ${z[a]}
      float lift=sin(pi*x);
      float drift=.024*force*p.y*p.y;
      p.xz+=wind*.017*lift*p.y;
      if(element==6.)p+=lift*vec3(sin(147.*x+j),cos(89.*x+t*17.),sin(121.*x-t*12.))*.038;
      if(element==1.)p.y+=.083*sin(14.*x-t*9.+delta)*lift;
      if(element==3.)p.xz+=.12*polar(t*1.41+4.*x+delta)*lift;
      if(style==2.)p.xz+=.24*polar(t+delta+x*4.)*lift;
      if(style==1.)p.y+=.12*sin(4.21*t+delta+6.32*x)*lift;
      p.xz*=.15+.85*launch;
      p.y*=.32+.68*launch;
      if(ph==0)prevPoint=p;
    }
    vec2 tangent=(mat3(modelViewMatrix)*(p-prevPoint)).xy;
    vec2 side=vec2(-tangent.y,tangent.x)/max(.00017,length(tangent));
    float shrink=${l(8)?"pow(max(.0,sin(pi*u)),.37)":l(0,6,7,13)?"1.":"pow(max(0.,sin(pi*u)),.63)"};
    if(style==2.)width*=1.53;
    if(style==3.)width*=1.47;
    pos=mix(p,prevPoint,.5);
    offset=side*w*width*shrink*launch;
    life=vec4(${l(0,1,2,3,6,7,11,13,14)?".39":"1."},u,w,a);
    coord=vec4(delta,b,c,j);
  `,`
    float u=life.y,w=life.z,h=life.w;
    float g=abs(w);
    float hair=air(vec2(u*19.7-t*1.36,w*3.4+coord.x));
    float threads=air(vec2(u*8.46+t*1.38,w*14.37+h));
    float streak=exp(-27.*abs(fract(u-t*.51-h+.5)-.5));
    float flow=w+.098*(hair-.5)+.028*sin(21.*u+t*.91);
    float edge=1.-smoothstep(.68,1.,abs(flow));
    float core=exp(-flow*flow*26.);
    float line=stroke(flow-.49+.046*threads,.031);
    float strand=stroke(flow+.38+.09*hair,.019);
    float fine=.065/(.065+fwidth(w));
    float striation=.38+.61*threads+.24*hair;
    ${l(8)?"core+=.69*exp(-abs(g-.71)*37.);":""}
    alpha=(.63*core+.34*striation+.34*streak)*edge;
    if(style==1.)alpha*=.76+.4*(hair-.53);
    if(style==2.)alpha=edge*(.38+.63*smoothstep(.36,.63,threads));
    if(style==3.)alpha=stroke(g,.84);
    else alpha+=fine*(line*.41+strand*.24)*edge;
    col=ramp(.29+.47*core+.2*hair+.26*streak)*(.79+1.31*core+.49*striation+release);
    col+=tip*(line*.47+strand*.21)*fine*(.68+.46*streak);
    if(style==3.)col=mix(mix(ink,mid,stroke(g,.67)),tip,stroke(g,.29));
    if(style==2.)col=ramp(.31+.52*threads+.32*core)*1.76;
    ${l(0,6,7,11,13)?`
    float window=.52+.48*sin(6.28318*u+coord.x*1.41+t*1.32);
    col*=.51+.31*window;
    alpha*=.77+.22*window;
    `:""}
    ${l(8)?`
    // The central shaft and barbs have different anisotropic highlights.
    // Split each vane into short groups so the tip looks like down.
    float row=floor(coord.w*.5);
    float layer=row<13.?0.:row<23.?1.:2.;
    float bend=abs(w+.06*sin(pi*u+coord.y*4.));
    float joints=u*19.-bend*(1.68-u)+.073*hair+.21*coord.y;
    float part=fract(joints)-.5;
    float gap=1.-smoothstep(.02,.031+.63*fwidth(joints),abs(part));
    float notch=smoothstep(.11,.91,bend)*gap*smoothstep(.32,.68,hair);
    float barbs=.5+.5*cos(joints*19.);
    float quill=stroke(w+.04*sin(pi*u),.031+.041*(1.-u));
    float sheen=pow(max(.0,sin(u*5.7+row*.36-t*2.39)),4.);
    float sideLight=.5+.5*sign(w);
    float outer=1.-smoothstep(.64,.99,bend+.28*notch+.071*(threads-.5));
    float gilding=stroke(bend-.72-.07*(hair-.5),.041);
    float ivory=smoothstep(.57,.98,u);
    vec3 pearl=mix(ink*.26,mid,.13+.24*sideLight+.17*threads+.087*barbs);
    pearl=mix(pearl,tip,.06+.21*sheen+.31*ivory);
    pearl*=.59+.26*hair+.39*sheen+.16*layer;
    col=pearl+tip*(1.51*quill+.96*gilding+ivory*1.07)*(.71+.5*streak+.36*sheen);
    alpha=outer*(.76+.15*sideLight+.26*sheen)*(1.-.76*notch);
    alpha+=gilding*.22;
    `:""}
  `,{divisions:Math.max(28,Math.ceil((c?65:f?124:91)*h)),add:!l(8)}),l(6,7,12,14)){let N=l(6)?2.09:l(12)?.82:l(14)?.47:1.04;x("sfera",1,5,`
      pos=position*${G(N)}*launch*(1.+.037*sin(4.3*t));
      pos.xz=roll(t*.36)*pos.xz;
      pos.y+=${G(l(6)?2.19:l(12)?2.84:l(14)?2.19:2.63)};
      vec3 n=normalize(vec3(.000001)+normalMatrix*(pos-vec3(0.,${G(l(6)?2.19:l(12)?2.84:l(14)?2.19:2.63)},0.)));
      coord=vec4(uv,n.xy);
      life=vec4(1.,n.z,a,d);
    `,`
      float rim=pow(1.-sat(life.y),1.92);
      float energy=air(q*vec2(12.,7.)-vec2(t*.67,.21*t));
      float fine=air(q*vec2(41.,26.)+energy*3.1+t*.18);
      ${l(6)?`
        vec2 hex=q*vec2(18.,10.);
        vec2 cell=vec2(1.,1.732);
        vec2 a=mod(hex,cell)-.5*cell;
        vec2 b=mod(hex+.5*cell,cell)-.5*cell;
        vec2 v=abs(dot(a,a)<dot(b,b)?a:b);
        float h=max(dot(v,vec2(.5,.866)),v.x);
        float line=stroke(h-.469,.019);
        col=ramp(.31+.48*line+.36*rim+.17*energy)*(1.12+rim+release);
        alpha=.061+.57*line+.64*rim+.11*energy;
      `:l(12)?`
        vec2 iris=coord.zw;
        float z=length(iris);

        float dilation=.206+.028*cos(t*2.74)+.087*exp(-abs(phase-.37)*13.);
        float sensitivity=1.+.21*smoothstep(.03,.34,phase);
        vec2 pupil=iris+vec2(.064*sin(t*1.37),.038*cos(t*1.54));
        float constrict=length(pupil*vec2(1.52,.68))*sensitivity;
        float angle=atan(pupil.y,pupil.x+.00001);
        float strands=air(vec2(angle*23.+sin(13.*angle)*.83,z*2.7-t*.27));
        float twist=air(vec2(angle*54.+1.78*strands,z*4.+sin(angle*7.)*.48));
        float pigment=.32*strands+.68*twist;
        float radial=exp(-19.*abs(z-.41-.086*strands));
        float ciliary=stroke(z-.78-.049*strands,.016);
        vec3 pigmentColor=ramp(.09+.65*pigment+.17*radial)*(.34+.68*strands+.53*twist);
        col=mix(ink*.013,pigmentColor,smoothstep(dilation-.02,dilation+.016,constrict));
        col=mix(col,ink*.12,smoothstep(.68,.88,z));
        col+=mix(mid,tip,.52)*(.37*radial+.88*ciliary+.63*rim);
        col+=tip*(1.1*stroke(z-.902,.012)+.5*stroke(constrict-dilation-.041,.012));
        vec2 gleam=iris+vec2(.31+.054*sin(t*.71),-.27);
        col+=tip*2.47*exp(-76.*dot(gleam,gleam));
        col+=tip*1.38*exp(-356.*dot(gleam-vec2(.17,.13),gleam-vec2(.17,.13)));
        alpha=.989;
      `:`
        float r=energy*.47+fine*.32+.31*rim;
        float sheet=exp(-19.*abs(energy-.52));
        float mist=air(q*vec2(8.,4.)+fine*.61+vec2(.13*t,-.26*t));
        col=ramp(r+.15*sheet)*(.27+.91*sheet+.61*rim+.37*release+.32*mist);
        col+=tip*pow(rim,2.38)*1.13;
        ${l(7)?`
        // Analytic ray intersections within the orb. Each spiral shell
        // revolves around a separate axis behind the turbulent glass.
        vec2 eye0=coord.zw;
        float chord=sqrt(max(0.,1.-dot(eye0,eye0)));
        float transmission=1.;
        vec3 light=vec3(0.);
        for(int i=0;i<${h>.7?9:5};i++){
          float along=(float(i)+.5)/${h>.7?"9.":"5."};
          vec3 here=vec3(eye0,chord*(1.-2.*along));
          here.xz=roll(.68*t+seedPhase)*here.xz;
          here.xy=roll(.39*t)*here.xy;
          float d=length(here);
          float theta=atan(here.y,here.x+.0001);
          float vortex=abs(here.z+.22*sin(3.*theta+9.4*d+t*2.37)*d-.037*sin(theta*17.-t));
          float shock=exp(-23.*vortex)*smoothstep(.15,.43,d)*(1.-smoothstep(.78,.96,d));
          float stellar=exp(-64.*d*d)+.43*exp(-12.*abs(d-.19));
          light+=transmission*(tip*stellar*1.38+mid*shock*.93);
          transmission*=1.-.52*shock;
        }
        col=col*(.19+.49*rim)+light*.96+tip*stroke(length(eye0)-.89,.014);
        `:""}

        alpha=.71+.29*rim;
      `}
    `,{sphere:!0,add:!1})}if(l(5)&&En(s,k,t.lod),!c){let N=l(0,3,5,8,12,13);x("diffused light",h>.61?23:11,4,`
      float phi=delta+tempo*(.13+.036*d);
      float radius=(.39+b*1.41)*launch;
      float y=u*(${N?"5.57+1.34*d":"2.41+1.36*d"});
      float arc=(.16+.38*c)*sin(3.14159*u);
      vec2 axis=polar(phi+.23*sin(u*3.1+t*.47+delta)*force);
      pos.y=.045+y;
      pos.xz=axis*(radius*(1.-.33*u)+arc*.69)+wind*.0091*y*y;
      pos.xz+=polar(phi+1.57)*w*(.19+.23*u+.38*d);
      life=vec4((.41+.36*sin(t*1.69+delta)+.27*c),u,w,a);
    `,`
      float h=life.y;
      float shaft=exp(-life.z*life.z*3.97)*(1.-smoothstep(.76,1.,abs(life.z)));
      float v0=air(vec2(life.z*4.3+life.w*214.,h*1.82-t*.37));
      float vapor=air(vec2(life.z*9.3+v0*1.76,h*3.46-t*.61+life.w*27.));
      float height=pow(max(0.,sin(pi*h)),.72);
      alpha=height*shaft*(.018+.12*vapor+.12*release)*smoothstep(.13,.74,v0);
      col=mix(mid,tip,smoothstep(.35,.99,v0)*.62)*(.57+.59*vapor);
    `,{divisions:h>.61?16:9})}x("light",2,4,`
    float h=.49+.51*launch;
    pos.y=j<.5?2.16*h:.21;
    offset=position.xy*(j<.5?vec2(2.07,2.4):vec2(2.34,.38))*h;
    life=vec4(1.,j,a,b);
  `,`
    float y=length(q);
    float field=pow(max(.0,1.-y),2.6);
    float flare=exp(-abs(q.y)*41.)*exp(-abs(q.x)*3.2);
    alpha=.19*field+.19*release*flare;
    if(style==3.)alpha*=.26;
    col=mid*(.76+release);
  `);let ie=l(1,2,8,14)?638:386,ae=f?1:p?.82:d?.42:.23;return x("particles",ie*w*ae*(t.quality==="eco"?.71:1),9,`
    float u0=fract(a+t*(.24+.32*d));
    float alpha=smoothstep(.0,.11,u0)*(1.-smoothstep(.72,1.,u0));
    float h=u0;
    float radius=.51+1.61*c;
    float angle=delta+u0*3.1+t*.83;
    ${l(0,3)?"h=1.-u0;":""}
    ${l(7,14)?"radius*=1.-u0;h=.12+u0*.39;":""}
    ${l(2,11)?"angle+=u0*5.8+t*1.68;radius=1.27+.79*b;":""}
    ${l(1,8,9)?"radius*=.69+phase*.91;":""}
    pos=vec3(0.,.042+4.89*h,0.);
    pos.xz=polar(angle)*radius*launch;
    pos.xz+=wind*(.11+.4*f)*u0*u0;
    pos.xz+=polar(14.*u0+delta)*.18*force;
    float scale=.014+.052*pow(e,5.);
    scale*=style>1.5?1.71:1.;
    float tail=style<1.6?(1.+d*4.71):1.;
    ${l(4)?"if(j<24.){tail=1.;scale=.114;}":""}
    offset=roll(.28*sin(delta+t))*position.xy*vec2(1.,tail)*scale;
    life=vec4(alpha,u0,j,c);
  `,`
    float r=length(q);
    float star=abs(q.x*q.y)*31.+r;
    float glint=1.-smoothstep(.31,.9,star);
    float body=length(q-vec2(0.,clamp(q.y,-.35,.2)));
    float center=.36*exp(-r*r*4.8)+.68*exp(-body*body*8.6);
    alpha=center+.46*glint;
    if(style==3.)alpha=step(abs(q.x)+abs(q.y),.69);
    if(style==2.)alpha=glint;
    ${l(4)?"if(life.z<24.)alpha=1.-smoothstep(.12,.27,min(abs(q.x),abs(q.y)));":""}
    col=ramp(.39+.61*life.w+.13*glint)*1.84;
  `),(N,W=0,U=0)=>{let E=Math.min(1,Math.max(0,N/n)),oe=_=>_*_*(3-2*_),X=oe(Math.min(1,E/.27)),R=oe(Math.min(1,(1-E)/.23)),Z=[1,1.31,.84,.72,.95,1.19,1.58,.63][o],D=N;k.tempo.value=D*Z,k.phase.value=t.loop?.5+.5*Math.sin(D*1.54):E,k.gain.value=t.loop?1:oe(Math.min(1,E/.11))*R,k.launch.value=t.loop?1:X*(.65+.35*R),k.release.value=t.loop?.28+.25*Math.sin(D*4.72):1.66*Math.exp(-Math.abs(E-.33)*15),k.wind.value.set(W,U),s.visible=k.gain.value>0}}var Cs={...pn,volley:$n,plumes:Ln,cataclysm:Ys,elemental:Dn,blade:$s,tracks:Co,rift:Nn,empower:On},Xn={vortex:Fn,flame:no,smoke:no,burst:no,dust:no,sparks:no,mist:no,splash:Ya,ripple:Ya,rain:Ya,snow:Ya,waterfall:Ya,fountain:Ya,wave:Ya,bolt:yo,portal:yo,laser:yo,beam:yo,orb:yo},z1=new Set("dust steps splash ripple smoke rain snow mist wind leaves motes fireflies waterfall fountain wave flame sparks burst shards stars".split(" "));function M1(s,t){s.kind==="vault"&&s.loop&&(t=Math.sin(2*Math.PI*t*(s.energy??1)*(s.rate??1)/s.duration));let e=s.gusts*(.46*Math.sin(t*1.65)+.39*Math.sin(.71*t+.4)+.15*Math.sin(t*4.3)),a=s.wind*(1+e),o=(s.direction+s.gusts*10*Math.sin(t*1.34))*Math.PI/180;return[a*Math.sin(o),-a*Math.cos(o)]}function T1(s){let t=new Set;s.traverse(e=>{if(e.geometry&&t.add(e.geometry),e.isInstancedMesh&&t.add(e),!!e.material)for(let a of[].concat(e.material)){t.add(a);for(let o of Object.values(a))o?.isTexture&&t.add(o);for(let o of Object.values(a.uniforms||{}))o?.value?.isTexture&&t.add(o.value)}}),t.forEach(e=>e.dispose()),s.removeFromParent()}function q1(s){let t=new ja.Group,e=[],a=s.style==="natural",o=ai(s.style),l=zo(s.style)==="cinematic",f=M=>{let v=new ja.Color(M);return a&&v.lerp(new ja.Color().setScalar(.24*v.r+.64*v.g+.12*v.b),.19).multiplyScalar(.79),o&&v.offsetHSL(0,.15,.02),s.style==="stylized"&&v.offsetHSL(.015,.07,.035),"#"+v.getHexString()},p=s.duration||6,c=s.repeat??s.loop??!0,d={value:1};t.name=s.short;let n=(M,v=!1,T=0)=>{let m=Cs[M]||(l||a||M==="portal"&&s.realm)&&Xn[M]||(M==="vortex"?Sn:z1.has(M)?dn:An),A=new ja.Group;A.name=M,t.add(A);let S={...s,look:s.style,style:zo(s.style),sourceKind:s.kind,kind:M,mod:v,seed:s.seed+127*T,colors:s.colors.map(f),density:s.density*(v?.82:1)*(a?.72:o?.76:1),turbulence:s.turbulence*(a?.64:o?1.26:1)};a&&!Cs[M]&&!Xn[M]&&(S.style="natural"),e.push((nr(S)||m)(A,S)),!v&&["splash","ripple","fountain","wave","waterfall"].includes(M)&&["Ice","Water","Arcane"].includes(S.element)&&e.push(ys(A,S));let k=di(A,S);if(k&&e.push(k),!v){let u=fi(A,S);u&&e.push(u)}s.loop||A.traverse(u=>{let x=u.material;!x?.isShaderMaterial||x.uniforms.uPlayEnvelope||!v&&Cs[M]||(x.uniforms={...x.uniforms,uPlayEnvelope:d},x.fragmentShader=`uniform float uPlayEnvelope;
`+x.fragmentShader.replace(/void\s+main\s*\(\s*(?:void)?\s*\)/,"void renderEffect()")+`
void main(){ renderEffect(); gl_FragColor.a *= uPlayEnvelope; }`)}),v&&s.main!==!1&&e[0].bindLayer?.(M,A)};s.main!==!1&&n(s.kind),s.mods.forEach((M,v)=>n(M,!0,v+1));let h=s.rate;function w(M,v,T,m=s.girth??1,A=s.stretch??1){t.scale.set(m,A,m).multiplyScalar(M*s.size),t.position.y=v,h=T}w(s.scale,s.height,s.rate);function G(M,v=M1(s,M)){let T=Math.max(0,M*s.energy*h),m=c?T%p:Math.min(p,T);t.visible=c||T<p;let A=c&&s.loop&&!["steps","tracks","elemental","electric","current","kiln","vault"].includes(s.kind)?T:m,S=s.shieldMode==="still",k=S?p*.42:lr(s,A),u=m/p;d.value=s.loop?1:ja.MathUtils.smoothstep(u,0,.038)*(1-ja.MathUtils.smoothstep(u,.78,1));for(let x=0;x<e.length;x++)e[x](k,S?0:v[0],S?0:v[1])}return G(0),{group:t,update:G,setTransform:w,get duration(){return p/(s.energy*h)},repeat:c,dispose:()=>T1(t)}}function A1(s,t=-1){let e=[14.2,15.95,17.8];if(t<0)return e.filter(o=>s>=o).length;let a=t;for(;a<3&&s>e[a]+.36;)a++;for(;a>0&&s<e[a-1]-.36;)a--;return a}function S1(s){let t=new ja.Group;t.name=s.short;let e=-1,a,o=s.scale,l=s.height,f=s.rate,p=0,c,d=s.girth??1,n=s.stretch??1,h=new Map;function w(m){if(m=Math.max(0,Math.min(3,Number(m)||0))|0,m===e)return;let A=[1,.72,.44,.22][m],S=h.get(m)||q1({...s,lod:m,density:Math.max(.06,s.density*A),quality:m>=2?"eco":s.quality,scale:o,height:l,rate:f});if(S.setTransform(o,l,f,d,n),S.update(p,c),a?.group.removeFromParent(),a=S,t.add(a.group),h.delete(m),h.set(m,S),h.size>2){let k=h.keys().next().value;h.get(k).dispose(),h.delete(k)}e=m}function G(m,A){p=Is(s,m,f),c=A,a.update(p,A)}function M(m,A,S,k=d,u=n){o=m,l=A,f=S,d=k,n=u,a.setTransform(m,A,S,k,u)}function v(m){w(A1(m,e))}w(s.lod);function T(){let m=0;for(let A of h.values())m+=js(A.group);return m}return{group:t,update:G,setTransform:M,setLOD:w,setDistance:v,estimateBytes:T,get lod(){return e},get duration(){return a.duration},get repeat(){return a.repeat},dispose(){for(let m of h.values())m.dispose();h.clear(),t.removeFromParent()}}}export{S1 as createVFX};
