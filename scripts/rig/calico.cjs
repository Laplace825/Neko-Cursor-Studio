// Neko-Cursor's calico. Paint in the rig's local coordinates before eyes, rims
// and effects are drawn. This module runs only while building the sprite atlas.
const {createCanvas, ImageData} = require('@napi-rs/canvas');
const rig = globalThis.CatRig;
const white = 0xfff8eb, ginger = 0xf2923c, ink = 0x302d35;
const density = 3;
const tile = createCanvas(1, 1);
const sq = x => x * x;

// CatCursor defines the ear as a stack of ellipses. Use more sections to
// keep the nearer ear opaque when the two colours overlap in profile.
function ears(sign, pose, hi, k) {
    const count = 17;
    return Array.from({length:count}, (_,i) => {
        const h = 25*i/(count-1);
        const width = (radius,power) => 1 + radius * (1 - (1-h/34)**power)**0.86;
        const outer = width(10.4,1.9), inner = width(12.5,1.6);
        const weight = k.smooth(-h,-34,-10);
        const a = -(pose.pitch || 0)*weight, b = -(pose.splay || 0)*weight;
        const dx = 0.5+(outer-inner)/2, dy = 28-h, dz = -0.5+0.06*h;
        const rise = dy*Math.cos(a) - dz*Math.sin(a);
        return {
            x:sign*(15+dx*Math.cos(b)-rise*Math.sin(b)),
            y:13+dx*Math.sin(b)+rise*Math.cos(b),
            z:-2+dy*Math.sin(a)+dz*Math.cos(a),
            hw:(outer+inner)/2, hh:1.5, th:width(9.5,1.5), a, b:sign*b
        };
    });
}

// Project world-space points onto a basis which follows the current pose.
function axis(origin, vector, k) {
    const scale = 1 / k.dot(vector,vector);
    return p => k.dot(k.sub(p,origin),vector) * scale;
}

function markings(b, k, side) {
    const headX = axis(b.head,b.headAxes.x,k);
    const headY = axis(b.head,b.headAxes.y,k);
    const headZ = axis(b.head,b.headAxes.z,k);
    const spine = k.sub(b.chest,b.pelvis);
    const back = k.back(b);
    const across = k.nrm(k.cross(back,spine));
    const lateral = axis(b.pelvis,across,k);
    const height = axis(b.pelvis,back,k);
    const length = axis(b.pelvis,spine,k);
    const tail = b.tail.map(k.project);
    const segments = tail.slice(1).map((b,i) => {
        const a = tail[i], dx = b.x-a.x, dy = b.y-a.y;
        return {a,dx,dy,dz:b.depth-a.depth,len2:dx*dx+dy*dy,
                x0:Math.min(a.x,b.x)-6,x1:Math.max(a.x,b.x)+6,
                y0:Math.min(a.y,b.y)-6,y1:Math.max(a.y,b.y)+6};
    });

    function head(p) {
        const x = side*headX(p), y = headY(p), z = headZ(p);
        // Two unequal caps, divided by a white blaze widening towards the nose.
        const blaze = 1.3 + 0.40 * Math.max(0,15-y) + 0.035 * Math.max(0,8-y)**2;
        const centre = 1.5 - y * 0.15;
        if (Math.abs(x - centre) < (z > 0 ? blaze : 1 + 0.018*sq(Math.max(0,14-y)))) return white;
        if (y > 14) return x < centre ? ginger : ink;
        if (x < centre && y > -5.5 - 0.3*(18-z) + 0.057*sq(x+16)) return ginger;
        if (x >= centre && y > 5.7 - 0.42*(19-z) + 0.045*sq(x-17)) return ink;
        return white;
    }

    function body(p) {
        const x = side*lateral(p), y = height(p), z = length(p)*30;
        // The patches wrap over the spine. The bib and socks stay white.
        if (sq((z-1)/12) + sq((x-8)/16) + sq((y-10)/17) < 1.08
            || sq((z-3)/9) + sq((x-13)/12) + sq((y+2)/12) < 1) return ginger;
        if (sq((z-23)/11) + sq((x-4)/14) + sq((y-10)/12) < 1.1
            || sq((z-20)/8) + sq((x-12)/11) + sq((y-4)/11) < 1) return ink;
        if (sq((z+4)/12) + sq((x+12)/12) + sq((y-2)/17) < 1.1) return ink;
        if (sq((z-16)/9.5) + sq((x+13)/10) + sq((y-3)/13) < 1) return ginger;
        return white;
    }

    function tailColour(u,v,depth) {
        let along = -1;
        for (let i = 0; i < segments.length; i++) {
            const part = segments[i];
            if (u<part.x0 || u>part.x1 || v<part.y0 || v>part.y1) continue;
            const {a,dx,dy,dz,len2} = part, x = u-a.x, y = v-a.y;
            const t = len2 < 1e-5 ? +(dz>0) : k.clamp((dx*x + dy*y) / len2,0,1);
            const radius = k.mix(k.DIM.tailR0,k.DIM.tailR1,((i+t)/segments.length)**0.9);
            const d2 = sq(radius+.45) - sq(x-t*dx) - sq(y-t*dy);
            if (d2<0) continue;
            const front = a.depth + t*dz + Math.sqrt(d2);
            if (front > depth) { depth=front; along=i+t; }
        }
        if (along<0) return 0;
        return along < 3 ? ink : along < 6.7 ? ginger : along < 8.5 ? white : ink;
    }

    return (u,v) => {
        const depth = k.depthAt(u,v,1<<k.TAIL);
        const ring = tailColour(u,v,depth);
        if (ring) return ring;
        if (depth < -1e8) return 0;
        const p = k.V(u,depth*k.SE-v*k.CE,depth*k.CE+v*k.SE);
        if (k.depthAt(u,v,(1<<k.SKULL)-1) === depth) return head(p);
        return body(p);
    };
}

function paint(ctx,b,pose,k,{coat}) {
    const colour = markings(b,k,coat.side);
    const points = [b.head,b.pelvis,b.chest,b.earL.tip,b.earR.tip,...b.tail,
        ...[b.legFL,b.legFR,b.legBL,b.legBR].flatMap(l => [l.knee,l.paw,l.toe])].map(k.project);
    const xs = points.map(p=>p.x), ys = points.map(p=>p.y);
    const left = Math.floor(Math.min(...xs))-24, top = Math.floor(Math.min(...ys))-24;
    const w = (Math.ceil(Math.max(...xs))+24-left)*density;
    const h = (Math.ceil(Math.max(...ys))+24-top)*density;
    const pixels = new Uint32Array(w*h);
    for (let y=0; y<h; y++) {
        const v = top + (y+.5)/density;
        for (let x=0; x<w; x++) {
            const c = colour(left+(x+.5)/density,v);
            if (c) pixels[y*w+x] = 0xff000000 | ((c & 255)<<16) | (c & 0xff00) | (c>>>16);
        }
    }
    // The rig smooths the silhouette between joints. Extend the texture a few
    // pixels into that seam; the existing vector clip defines the outer edge.
    const dist = new Uint8Array(w*h);
    for (let i=0; i<pixels.length; i++) {
        if (pixels[i]) continue;
        const a = i > 0 ? dist[i-1] : 255, b = i >= w ? dist[i-w] : 255;
        const nearest = Math.min(a,b);
        if (nearest > 5*density) { dist[i]=255; continue; }
        dist[i] = nearest + 1;
        pixels[i] = a<b ? pixels[i-1] : pixels[i-w];
    }
    for (let i=pixels.length-1; i>=0; i--) {
        if (dist[i]<=1) continue;
        const a = dist[i+1] ?? 255, b = dist[i+w] ?? 255;
        const nearest = Math.min(a,b);
        if (nearest+1 >= dist[i]) continue;
        dist[i] = nearest + 1;
        pixels[i] = a<b ? pixels[i+1] : pixels[i+w];
    }
    tile.width=w; tile.height=h;
    tile.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),w,h),0,0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tile,left,top,w/density,h/density);
    ctx.strokeStyle = 'rgba(79,51,28,0.47)';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    const facing = k.project(k.nrm(b.headAxes.z)).depth;
    if (facing > 0.35) {
        ctx.globalAlpha *= k.smooth(facing,0.35,0.85);
        ctx.fillStyle = '#f3a18b';
        for (const [ear,sign] of [[b.earL,1],[b.earR,-1]]) {
            const point = (t, dx) => {
                const axis = k.lerpV(ear.base,ear.tip,t);
                return k.project(k.add(k.add(axis,b.headAxes.x,sign*dx),b.headAxes.z,9-9*t));
            };
            const a=point(.78,0), l=point(.23,-4.8), r=point(.24,4.7);
            const center=point(.32,0);
            if (k.depthAt(center.x,center.y,(1<<k.EARL)|(1<<k.EARR)) > center.depth+1) continue;
            ctx.beginPath();
            ctx.moveTo(a.x,a.y);
            ctx.lineTo(l.x,l.y);
            ctx.quadraticCurveTo(center.x,center.y,r.x,r.y);
            ctx.closePath();
            ctx.fill();
        }
    }
}

function face(ctx,b,pose,k) {
    const nose = k.decal(b,0,-0.15,0.8);
    const dots = [[-1.9,0.8],[1.9,0.8],[0,-1.4]].map(([x,y])=>nose(x,y));
    if (dots.every(d=>d.ok)) {
        ctx.fillStyle='#cb7065';
        ctx.beginPath();
        dots.forEach(d=>ctx.lineTo(d.u,d.v));
        ctx.fill();
    }
    if (pose.eyes.open < 0.75 || pose.eyes.dizzy || pose.eyes.happy) return;
    for (const sign of [-1,1]) {
        const eye = k.decal(b,sign*k.DIM.eyeAz,k.DIM.eyeEl);
        const glint = eye(-1.5,1.6);
        if (glint.ok && glint.f>0.32) {
            ctx.fillStyle='#fff9e8';
            ctx.beginPath();
            ctx.arc(glint.u,glint.v,1.08,0,2*Math.PI);
            ctx.fill();
        }
    }
}

const coat = {...rig.COATS.orange, label:'Calico', fur:'#fff8eb', rim:'#886f60',
              eye:'#eead43', lid:'#392a28', pupil:'#231a19', stripe:null};
rig.addAnimal('calico',{paint,face,ears,coats:{
    calico:{...coat,side:1},
    calicoReverse:{...coat,side:-1}
}});
