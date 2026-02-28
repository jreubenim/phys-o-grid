import React, { useState, useEffect, useRef } from 'react';
import * as THREE from 'three';

// --- TELEMETRY & CONSTANTS ---
const COLORS = {
  bg: '#020205',
  healthy: '#00FFFF', // Cyan
  warning: '#FFA500', // Orange
  critical: '#FF0000', // Red
  line: '#111133',
  agentPerception: '#FF00FF', // Magenta
  agentDiagnostics: '#00FF00', // Green
  agentAction: '#FFFF00', // Yellow
  agentTelemetry: '#0088FF', // Deep Blue
  agentOrchestrator: '#FFFFFF' // White
};

const TOUR_STEPS = [
  { target: 'CORE', title: 'CENTRAL HV HUB', desc: 'The nuclear core of the macro-grid. High-voltage lines radiate from here to regional substations. Thermal runaways here cascade globally.' },
  { target: 'SUBSTATION', title: 'REGIONAL SUBSTATION', desc: 'Steps down high-voltage power for local distribution. Agents monitor transformer health and load balance here.' },
  { target: 'SOLAR', title: 'SOLAR ARRAY ENDPOINT', desc: 'Renewable generation node. Output fluctuates based on simulated weather and irradiance metrics.' },
  { target: 'WIND', title: 'WIND TURBINE ENDPOINT', desc: 'Kinetic generation node. Telemetry tracks rotor RPM and bearing vibration signatures.' },
  { target: 'CITY', title: 'URBAN DATA CENTERS', desc: 'Massive draw endpoints. Load spikes here can trigger grid-wide brownouts if BESS reserves are depleted.' },
  { target: 'AGENT', title: 'OBSERVABILITY SWARM', desc: 'AI agents hovering above critical infrastructure. They process telemetry, correlate anomalies, and dispatch interventions.' },
  { target: 'GLOBAL', title: 'MACRO-SCALE VIEW', desc: 'Full physical observability restored. The swarm continues to monitor all interconnected nodes.' }
];

const apiKey = ""; // Add Gemini API Key here later

async function fetchGemini(prompt, requireJson = false) {
  if (!apiKey) throw new Error("API Key required");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const payload = { contents: [{ parts: [{ text: prompt }] }] };
  if (requireJson) {
    payload.generationConfig = { responseMimeType: "application/json" };
  }

  let retries = 3;
  let delay = 1000;
  while (retries > 0) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('API Error: ' + res.statusText);
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      return requireJson ? JSON.parse(text) : text;
    } catch (err) {
      retries--;
      if (retries === 0) throw err;
      await new Promise(r => setTimeout(r, delay));
      delay *= 2;
    }
  }
}

// --- HELPER TO CREATE GLOW TEXTURE ---
function createGlowTexture(colorStr = 'rgba(255, 255, 255, 1)') {
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, colorStr);
  grad.addColorStop(0.2, colorStr.replace('1)', '0.8)'));
  grad.addColorStop(1, colorStr.replace('1)', '0)'));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

// --- 3D CANVAS COMPONENT ---
const ThreeCanvas = ({ telemetry, tourTarget }) => {
  const mountRef = useRef(null);
  const labelsRef = useRef({});
  const telemetryRef = useRef(telemetry);
  const tourTargetRef = useRef(tourTarget);

  useEffect(() => { telemetryRef.current = telemetry; }, [telemetry]);
  useEffect(() => { tourTargetRef.current = tourTarget; }, [tourTarget]);

  useEffect(() => {
    if (!mountRef.current) return;

    // 1. Setup Scene, Camera, Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.bg);
    scene.fog = new THREE.FogExp2(COLORS.bg, 0.015);

    const camera = new THREE.PerspectiveCamera(50, mountRef.current.clientWidth / mountRef.current.clientHeight, 0.1, 500);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mountRef.current.appendChild(renderer.domElement);

    // Custom Camera Controls
    let targetTheta = Math.PI / 4;
    let targetPhi = Math.PI / 3;
    let currentTheta = targetTheta;
    let currentPhi = targetPhi;
    let radius = 60;
    let targetRadius = 60;
    let isDragging = false;

    let lookAtVec = new THREE.Vector3(0, 0, 0);
    let targetLookAtVec = new THREE.Vector3(0, 0, 0);
    let currentTourTarget = 'GLOBAL';

    // Base Grid
    const grid = new THREE.GridHelper(200, 100, 0x111122, 0x050510);
    grid.position.y = -0.1;
    scene.add(grid);

    const glowTexHealthy = createGlowTexture('rgba(0, 255, 255, 1)');
    const glowTexCritical = createGlowTexture('rgba(255, 0, 0, 1)');
    const sceneRefs = { animations: [], particles: [], agents: [], nodes: [] };

    // --- PROCEDURAL GRID GENERATION ---
    const nodes = [];
    const edges = [];
    const materials = {
      healthy: new THREE.MeshBasicMaterial({ color: COLORS.healthy, wireframe: true }),
      warning: new THREE.MeshBasicMaterial({ color: COLORS.warning, wireframe: true }),
      critical: new THREE.MeshBasicMaterial({ color: COLORS.critical, wireframe: true }),
    };

    // 1. Core Generator (Nuclear/HV Hub)
    const corePos = new THREE.Vector3(0, 0, 0);
    nodes.push({ id: 'CORE', pos: corePos, type: 'CORE' });
    const coreGroup = new THREE.Group();
    coreGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(4, 2), materials.healthy));
    coreGroup.add(new THREE.Mesh(new THREE.TorusGeometry(6, 0.2, 16, 100), materials.healthy));
    scene.add(coreGroup);
    sceneRefs.nodes.push({ id: 'CORE', group: coreGroup, type: 'CORE' });

    // 2. Regional Substations Ring
    const subCount = 5;
    const subRadius = 20;
    for(let i=0; i<subCount; i++) {
      const angle = (i / subCount) * Math.PI * 2;
      const pos = new THREE.Vector3(Math.cos(angle)*subRadius, 0, Math.sin(angle)*subRadius);
      const id = `SUB_${i}`;
      nodes.push({ id, pos, type: 'SUBSTATION' });
      edges.push({ start: corePos, end: pos, type: 'HV', targetId: id, flowDir: 'out' });

      const subGroup = new THREE.Group();
      subGroup.position.copy(pos);
      subGroup.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), materials.healthy));
      subGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 0.5, 8), materials.healthy));
      scene.add(subGroup);
      sceneRefs.nodes.push({ id, group: subGroup, type: 'SUBSTATION' });
    }

    // 3. Sprawling Endpoints (City, Solar, Wind)
    const endpointCount = 45;
    for(let i=0; i<endpointCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = subRadius + 10 + Math.random() * 25;
      const pos = new THREE.Vector3(Math.cos(angle)*r, 0, Math.sin(angle)*r);
      const typeRand = Math.random();
      const type = typeRand > 0.6 ? 'CITY' : (typeRand > 0.3 ? 'SOLAR' : 'WIND');
      const id = `EP_${i}`;
      nodes.push({ id, pos, type });

      let nearestSub = 0;
      let minD = Infinity;
      for(let j=0; j<subCount; j++) {
        const d = pos.distanceTo(nodes[j+1].pos);
        if(d < minD) { minD = d; nearestSub = j; }
      }
      edges.push({ start: nodes[nearestSub+1].pos, end: pos, type: 'MV', flowDir: type === 'CITY' ? 'out' : 'in', targetId: id });

      const epGroup = new THREE.Group();
      epGroup.position.copy(pos);

      if(type === 'CITY') {
        const bCount = 3 + Math.floor(Math.random() * 4);
        for(let b=0; b<bCount; b++) {
          const h = 1 + Math.random() * 3;
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, h, 0.8), materials.healthy);
          mesh.position.set((Math.random()-0.5)*2, h/2, (Math.random()-0.5)*2);
          epGroup.add(mesh);
        }
      } else if (type === 'SOLAR') {
        for(let x=-1; x<=1; x++) {
          for(let z=-1; z<=1; z++) {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 0.8), materials.healthy);
            mesh.position.set(x*1, 0.2, z*1);
            epGroup.add(mesh);
          }
        }
      } else if (type === 'WIND') {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.3, 3, 4), materials.healthy);
        tower.position.y = 1.5;
        epGroup.add(tower);
        const blades = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2, 0.1), materials.healthy);
        blades.position.set(0, 3, 0.2);
        epGroup.add(blades);
        sceneRefs.animations.push((t) => blades.rotation.z -= 0.05);
      }
      scene.add(epGroup);
      sceneRefs.nodes.push({ id, group: epGroup, type });
    }

    // --- SWARM AGENT VISUALIZATION ---
    const agentsDef = [
      { id: 'Orchestrator', color: COLORS.agentOrchestrator, nodeIndex: 0, geo: new THREE.OctahedronGeometry(1.5, 0) },
      { id: 'Diagnostics', color: COLORS.agentDiagnostics, nodeIndex: 1, geo: new THREE.TetrahedronGeometry(1.5, 0) },
      { id: 'Telemetry', color: COLORS.agentTelemetry, nodeIndex: 2, geo: new THREE.BoxGeometry(1.5, 1.5, 1.5) },
      { id: 'Perception', color: COLORS.agentPerception, nodeIndex: 3, geo: new THREE.ConeGeometry(1, 2, 4) },
      { id: 'Action', color: COLORS.agentAction, nodeIndex: 4, geo: new THREE.DodecahedronGeometry(1, 0) }
    ];

    agentsDef.forEach(agent => {
      const targetPos = nodes[agent.nodeIndex].pos;
      const group = new THREE.Group();
      group.position.set(targetPos.x, targetPos.y + 8, targetPos.z);

      const mesh = new THREE.Mesh(agent.geo, new THREE.MeshBasicMaterial({ color: agent.color, wireframe: true }));
      group.add(mesh);

      const laserGeo = new THREE.CylinderGeometry(0.05, 2, 8, 8);
      const laserMat = new THREE.MeshBasicMaterial({ color: agent.color, transparent: true, opacity: 0.1, wireframe: true });
      const laser = new THREE.Mesh(laserGeo, laserMat);
      laser.position.y = -4;
      group.add(laser);

      scene.add(group);
      sceneRefs.agents.push({ group, mesh, data: agent });
    });

    // --- PHYSICAL TUBES & ELECTRONS ---
    edges.forEach((edge) => {
      const midX = (edge.start.x + edge.end.x) / 2;
      const midZ = (edge.start.z + edge.end.z) / 2;
      const height = edge.type === 'HV' ? 6 : 2;
      const curve = new THREE.QuadraticBezierCurve3(edge.start, new THREE.Vector3(midX, height, midZ), edge.end);

      // Physical Tubes
      const tubeRadius = edge.type === 'HV' ? 0.25 : 0.1;
      const tubeGeo = new THREE.TubeGeometry(curve, 30, tubeRadius, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: COLORS.line,
        wireframe: true,
        transparent: true,
        opacity: 0.6
      });
      scene.add(new THREE.Mesh(tubeGeo, tubeMat));

      // Electrons flowing through tubes
      const numElectrons = edge.type === 'HV' ? 6 : 3;
      for (let e = 0; e < numElectrons; e++) {
        const particleMat = new THREE.MeshBasicMaterial({ color: COLORS.healthy });
        const electronRadius = edge.type === 'HV' ? 0.15 : 0.05;
        const particle = new THREE.Mesh(new THREE.SphereGeometry(electronRadius, 8, 8), particleMat);

        const spriteMat = new THREE.SpriteMaterial({ map: glowTexHealthy, color: COLORS.healthy, transparent: true, blending: THREE.AdditiveBlending });
        const sprite = new THREE.Sprite(spriteMat);
        sprite.scale.set(1.5, 1.5, 1.5);
        particle.add(sprite);

        scene.add(particle);
        sceneRefs.particles.push({
          curve, particle, mat: particleMat, spriteMat,
          type: edge.type, flowDir: edge.flowDir, targetId: edge.targetId,
          offset: e / numElectrons
        });
      }
    });

    // --- ANIMATION LOOP ---
    let time = 0;
    let frameId;

    function updateLabel(id, pos3D, yOffset) {
        const el = labelsRef.current[id];
        if(!el) return;
        const pos = pos3D.clone();
        pos.y += yOffset;
        pos.project(camera);
        const x = (pos.x * 0.5 + 0.5) * mountRef.current.clientWidth;
        const y = (pos.y * -0.5 + 0.5) * mountRef.current.clientHeight;

        if (pos.z > 1) {
            el.style.opacity = 0;
        } else {
            el.style.opacity = 1;
            el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
        }
    }

    function animate() {
        frameId = requestAnimationFrame(animate);
        time += 0.016;

        const tel = telemetryRef.current;
        if(!tel) return;

        // --- TOUR CAMERA LOGIC ---
        const requestedTarget = tourTargetRef.current;
        if (requestedTarget !== currentTourTarget) {
            currentTourTarget = requestedTarget;

            let focusNode = null;
            if (requestedTarget === 'CORE') focusNode = nodes.find(n => n.type === 'CORE');
            else if (requestedTarget === 'SUBSTATION') focusNode = nodes.find(n => n.type === 'SUBSTATION');
            else if (requestedTarget === 'SOLAR') focusNode = nodes.find(n => n.type === 'SOLAR');
            else if (requestedTarget === 'WIND') focusNode = nodes.find(n => n.type === 'WIND');
            else if (requestedTarget === 'CITY') focusNode = nodes.find(n => n.type === 'CITY');
            else if (requestedTarget === 'AGENT') focusNode = nodes.find(n => n.type === 'CORE');

            if (requestedTarget === 'GLOBAL') {
                targetLookAtVec.set(0, 0, 0);
                targetRadius = 80;
                targetTheta = Math.PI / 4;
                targetPhi = Math.PI / 3;
            } else if (focusNode) {
                targetLookAtVec.copy(focusNode.pos);
                if (requestedTarget === 'AGENT') {
                    targetLookAtVec.y = 8;
                    targetRadius = 20;
                    targetPhi = Math.PI / 2 - 0.1;
                } else if (requestedTarget === 'CORE') {
                    targetRadius = 25;
                    targetPhi = Math.PI / 3;
                } else {
                    targetRadius = 12;
                    targetPhi = Math.PI / 2.5;
                }
            }
        }

        lookAtVec.lerp(targetLookAtVec, 0.05);
        currentTheta += (targetTheta - currentTheta) * 0.05;
        currentPhi += (targetPhi - currentPhi) * 0.05;
        radius += (targetRadius - radius) * 0.05;

        camera.position.x = lookAtVec.x + radius * Math.sin(currentPhi) * Math.cos(currentTheta);
        camera.position.y = lookAtVec.y + radius * Math.cos(currentPhi);
        camera.position.z = lookAtVec.z + radius * Math.sin(currentPhi) * Math.sin(currentTheta);
        camera.lookAt(lookAtVec);

        // State Updates
        sceneRefs.nodes.forEach(n => {
          if(n.id === 'CORE') {
            n.group.rotation.y = time * 0.2;
            n.group.rotation.z = time * 0.1;
            const mat = n.group.children[0].material;
            if(tel.transformerStatus === 'CRITICAL') {
              n.group.scale.setScalar(1 + Math.sin(time * 20) * 0.05);
              mat.color.set(COLORS.critical);
            } else {
              n.group.scale.setScalar(1);
              mat.color.set(tel.transformerStatus === 'WARNING' ? COLORS.warning : COLORS.healthy);
            }
          }
        });

        sceneRefs.animations.forEach(fn => fn(time));

        sceneRefs.agents.forEach(a => {
          a.group.position.y = nodes[a.data.nodeIndex].pos.y + 8 + Math.sin(time * 2 + a.data.nodeIndex) * 1;
          a.mesh.rotation.y += 0.02;
          a.mesh.rotation.x += 0.01;
        });

        sceneRefs.particles.forEach(p => {
            let speed = p.type === 'HV' ? 1.5 : 0.8;
            let dir = p.flowDir === 'in' ? -1 : 1;

            if(tel.dataCenterLoad > 100 && p.flowDir === 'out') speed *= 2;
            if(tel.solarOutput > 80 && p.flowDir === 'in') speed *= 2;

            let t = ((time * speed * 0.2) + p.offset) % 1;
            if(t < 0) t += 1;
            if(dir === -1) t = 1 - t;

            const pos = p.curve.getPoint(t);
            let pColor = COLORS.healthy;

            if(tel.transformerStatus === 'CRITICAL' && p.type === 'HV') {
                pos.x += (Math.random() - 0.5) * 0.5;
                pos.y += (Math.random() - 0.5) * 0.5;
                pColor = COLORS.critical;
            } else if (tel.transformerStatus === 'WARNING' && p.type === 'HV') {
                pColor = COLORS.warning;
            }

            p.particle.position.copy(pos);
            p.mat.color.set(pColor);
            p.spriteMat.color.set(pColor);
            p.spriteMat.map = pColor === COLORS.critical ? glowTexCritical : glowTexHealthy;
        });

        updateLabel('CORE', corePos, 6);
        agentsDef.forEach(a => updateLabel(`agent_${a.id}`, nodes[a.nodeIndex].pos, 12));

        renderer.render(scene, camera);
    }
    animate();

    const canvas = renderer.domElement;
    const onPointerDown = () => isDragging = true;
    const onPointerUp = () => isDragging = false;
    const onPointerMove = (e) => {
        if (isDragging) {
            targetTheta -= e.movementX * 0.005;
            targetPhi -= e.movementY * 0.005;
            targetPhi = Math.max(0.1, Math.min(Math.PI / 2 - 0.05, targetPhi));
        }
    };
    const onWheel = (e) => {
        targetRadius += e.deltaY * 0.05;
        targetRadius = Math.max(20, Math.min(150, targetRadius));
    };
    const onResize = () => {
        camera.aspect = mountRef.current.clientWidth / mountRef.current.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('wheel', onWheel);
    window.addEventListener('resize', onResize);

    return () => {
        cancelAnimationFrame(frameId);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('resize', onResize);
        mountRef.current?.removeChild(renderer.domElement);
        renderer.dispose();
    };
  }, []);

  const Label = ({ id, text, value, status = 'NORMAL', colorOverride }) => (
    <div
      ref={el => labelsRef.current[id] = el}
      className={`absolute top-0 left-0 bg-black/80 border text-[10px] font-mono p-1.5 rounded whitespace-nowrap backdrop-blur-md transition-colors duration-300 pointer-events-none select-none z-10
        ${status === 'CRITICAL' ? 'border-red-500/80 text-red-400 shadow-[0_0_10px_rgba(255,0,0,0.5)]' :
          status === 'WARNING' ? 'border-orange-500/80 text-orange-400' :
          'border-cyan-500/30 text-cyan-500'}`}
      style={{
        transform: 'translate(-50%, -50%) translate(-999px, -999px)', opacity: 0,
        borderColor: colorOverride ? colorOverride : undefined,
        color: colorOverride ? colorOverride : undefined
      }}
    >
      <div className="font-bold opacity-80">{text}</div>
      {value && <div className="text-[9px] mt-0.5 opacity-60">{value}</div>}
    </div>
  );

  return (
    <div className="w-full h-full relative overflow-hidden" ref={mountRef}>
      <Label id="CORE" text="MAIN GRID HUB" value={`STATUS: ${telemetry.transformerStatus}`} status={telemetry.transformerStatus} />
      <Label id="agent_Orchestrator" text="[SRE] ORCHESTRATOR" colorOverride={COLORS.agentOrchestrator} />
      <Label id="agent_Diagnostics" text="[RCA] DIAGNOSTICS" colorOverride={COLORS.agentDiagnostics} />
      <Label id="agent_Telemetry" text="[METRICS] TELEMETRY" colorOverride={COLORS.agentTelemetry} />
      <Label id="agent_Perception" text="[VISION] PERCEPTION" colorOverride={COLORS.agentPerception} />
      <Label id="agent_Action" text="[EXEC] ACTION" colorOverride={COLORS.agentAction} />
      <div className="absolute bottom-4 left-4 text-cyan-600/50 text-[10px] pointer-events-none font-mono flex flex-col gap-1">
        <span>[MOUSE_DRAG] Rotate Camera</span>
        <span>[SCROLL_WHEEL] Zoom In/Out</span>
      </div>
    </div>
  );
};

// --- MAIN APPLICATION ---
export default function App() {
  const [telemetry, setTelemetry] = useState({
    solarOutput: 80,
    windSpeed: 12,
    batteryCharge: 65,
    dataCenterLoad: 90,
    transformerStatus: 'NORMAL'
  });

  const [logs, setLogs] = useState([
    { time: new Date().toLocaleTimeString(), agent: 'Orchestrator', msg: 'Macro-Grid Swarm initialized. 55 nodes active.' }
  ]);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiReport, setAiReport] = useState(null);
  const [commandText, setCommandText] = useState('');
  const [isCommanding, setIsCommanding] = useState(false);
  const [tourState, setTourState] = useState({ active: false, step: 0 });

  const addLog = (agent, msg, isAlert = false) => {
    setLogs(prev => [{ time: new Date().toLocaleTimeString(), agent, msg, isAlert }, ...prev].slice(0, 15));
  };

  const generateInsights = async () => {
    setIsAnalyzing(true);
    try {
      const prompt = `You are the lead orchestrator of an AI physical observability swarm monitoring a massive regional power grid.
      Current Telemetry: ${JSON.stringify(telemetry)}
      Recent Agent Logs: ${JSON.stringify(logs)}
      Analyze the current state of the macro-grid. Identify any structural risks, explain the flow dynamics across the 50+ nodes, and recommend immediate actions.
      Keep the response highly technical, concise, and cyberpunk-themed. Do not use markdown formatting, use plain text with clear spacing.`;

      const report = await fetchGemini(prompt, false);
      setAiReport(report);
    } catch (error) {
      setAiReport("ERROR: Failed to establish uplink with Swarm Intelligence. Did you set the API key?");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleCommand = async (e) => {
    e.preventDefault();
    if (!commandText.trim()) return;
    setIsCommanding(true);
    addLog('Orchestrator', `Processing command: "${commandText}"`);

    try {
      const prompt = `You are a simulation controller for a massive power grid. Current Telemetry: ${JSON.stringify(telemetry)}
      User Command: "${commandText}"
      Determine how this command affects the grid's telemetry. Output a JSON object with the new telemetry values.
      Schema MUST EXACTLY MATCH THIS: {"solarOutput": number (0-100), "windSpeed": number (0-30), "batteryCharge": number (0-100), "dataCenterLoad": number (0-200), "transformerStatus": "NORMAL" | "WARNING" | "CRITICAL", "logMessage": "A short summary"}`;

      const result = await fetchGemini(prompt, true);
      setTelemetry(prev => ({ ...prev, ...result }));
      addLog('Orchestrator', `Command executed: ${result.logMessage}`, result.transformerStatus === 'CRITICAL');
      setCommandText('');
    } catch (error) {
      addLog('Orchestrator', 'ERROR: Command parsing failed. Model unavailable or invalid key.', true);
    } finally {
      setIsCommanding(false);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => {
      setTelemetry((prev) => {
        const newSolar = Math.max(0, Math.min(100, prev.solarOutput + (Math.random() - 0.5) * 10));
        const newWind = Math.max(0, Math.min(25, prev.windSpeed + (Math.random() - 0.5) * 3));
        const newLoad = Math.max(50, Math.min(150, prev.dataCenterLoad + (Math.random() - 0.5) * 15));
        const netEnergy = (newSolar + newWind * 4) - newLoad;
        const newBat = Math.max(0, Math.min(100, prev.batteryCharge + (netEnergy > 0 ? 0.5 : -0.5)));

        let status = 'NORMAL';
        if (newLoad > 140) status = 'WARNING';
        if (Math.random() < 0.05 || (prev.transformerStatus === 'CRITICAL' && newLoad > 100)) status = 'CRITICAL';

        return { solarOutput: newSolar, windSpeed: newWind, batteryCharge: newBat, dataCenterLoad: newLoad, transformerStatus: status };
      });
    }, 1500);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (telemetry.transformerStatus === 'CRITICAL') {
      addLog('Perception', 'Cascading thermal anomaly detected across Central HV Hub.', true);
      setTimeout(() => addLog('Diagnostics', 'Correlation: Regional load > 140MW causing line sag and thermal runaway.', true), 800);
      setTimeout(() => addLog('Action', 'Throttling Sector 4 Data Centers. Discharging BESS reserves into HV lines.', true), 1600);
    } else if (telemetry.transformerStatus === 'WARNING') {
      addLog('Telemetry', 'Central Hub transmission load approaching physical limits.');
    } else if (telemetry.dataCenterLoad < 100 && logs[0]?.isAlert) {
      addLog('Orchestrator', 'Macro-grid stabilized. Thermal parameters nominal.');
    }
  }, [telemetry.transformerStatus]);

  return (
    <div className="w-full h-screen flex text-gray-200 font-sans" style={{ backgroundColor: COLORS.bg }}>

      {tourState.active && (
        <div className="absolute bottom-10 left-1/2 transform -translate-x-1/2 z-50 w-[500px] bg-black/80 border border-fuchsia-500/50 rounded p-6 shadow-[0_0_30px_rgba(255,0,255,0.15)] backdrop-blur-md">
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-fuchsia-400 font-bold font-mono text-lg">
              [{tourState.step + 1}/{TOUR_STEPS.length}] {TOUR_STEPS[tourState.step].title}
            </h3>
            <button onClick={() => setTourState({ active: false, step: 0 })} className="text-fuchsia-600 hover:text-fuchsia-300 font-bold">X</button>
          </div>
          <p className="text-fuchsia-100/80 font-mono text-xs leading-relaxed mb-6">
            {TOUR_STEPS[tourState.step].desc}
          </p>
          <div className="flex justify-between">
            <button
              onClick={() => setTourState(prev => ({ ...prev, step: Math.max(0, prev.step - 1) }))}
              disabled={tourState.step === 0}
              className="px-4 py-2 bg-fuchsia-900/30 border border-fuchsia-800 hover:bg-fuchsia-800/60 disabled:opacity-30 text-fuchsia-300 font-mono text-xs rounded transition-colors"
            >
              &lt; PREV
            </button>
            {tourState.step < TOUR_STEPS.length - 1 ? (
              <button
                onClick={() => setTourState(prev => ({ ...prev, step: prev.step + 1 }))}
                className="px-4 py-2 bg-fuchsia-600/30 border border-fuchsia-500 hover:bg-fuchsia-500/60 text-fuchsia-100 font-mono text-xs rounded shadow-[0_0_10px_rgba(255,0,255,0.2)] transition-colors"
              >
                NEXT STOP &gt;
              </button>
            ) : (
              <button
                onClick={() => setTourState({ active: false, step: 0 })}
                className="px-4 py-2 bg-green-600/30 border border-green-500 hover:bg-green-500/60 text-green-100 font-mono text-xs rounded shadow-[0_0_10px_rgba(0,255,0,0.2)] transition-colors"
              >
                END TOUR
              </button>
            )}
          </div>
        </div>
      )}

      {aiReport && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#0a0a10] border border-cyan-500 p-6 rounded max-w-3xl w-full shadow-[0_0_40px_rgba(0,255,255,0.15)] relative">
            <button onClick={() => setAiReport(null)} className="absolute top-4 right-4 text-cyan-500 hover:text-white font-bold">X</button>
            <h2 className="text-xl font-bold text-cyan-400 font-mono mb-4">MACRO-SWARM DIAGNOSTIC UPLINK</h2>
            <div className="font-mono text-sm text-cyan-100 whitespace-pre-wrap max-h-[60vh] overflow-y-auto leading-relaxed">
              {aiReport}
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 relative">
        <div className="absolute top-4 left-4 z-20 bg-black/60 p-4 border border-cyan-900 rounded backdrop-blur pointer-events-none">
          <h1 className="text-xl font-bold text-cyan-400 tracking-wider">PhysO // Macro-Swarm</h1>
          <p className="text-xs text-cyan-600 font-mono mt-1">REGIONAL INFRASTRUCTURE OBSERVABILITY</p>
          <div className="mt-3 flex gap-4 text-[10px] font-mono border-t border-cyan-900/50 pt-2">
            <div className="flex items-center gap-1"><div className="w-2 h-2 rounded bg-cyan-400"></div> Nominal</div>
            <div className="flex items-center gap-1"><div className="w-2 h-2 rounded bg-red-500"></div> Critical</div>
            <div className="flex items-center gap-1"><div className="w-2 h-2 rounded border border-white"></div> AI Agent</div>
          </div>
        </div>
        <ThreeCanvas telemetry={telemetry} tourTarget={tourState.active ? TOUR_STEPS[tourState.step].target : 'GLOBAL'} />
      </div>

      <div className="w-[450px] bg-[#05050a] border-l border-cyan-900/50 flex flex-col z-10 shadow-2xl">
        <div className="p-4 border-b border-cyan-900/50 bg-[#020205]">
          <h2 className="text-sm font-bold text-cyan-500 font-mono">AGENT_SWARM.LOG</h2>
          <div className="flex items-center mt-2 space-x-2">
            <span className="flex h-2 w-2">
              <span className={`animate-ping absolute inline-flex h-2 w-2 rounded-full opacity-75 ${telemetry.transformerStatus === 'CRITICAL' ? 'bg-red-500' : 'bg-cyan-400'}`}></span>
              <span className={`relative inline-flex rounded-full h-2 w-2 ${telemetry.transformerStatus === 'CRITICAL' ? 'bg-red-500' : 'bg-cyan-500'}`}></span>
            </span>
            <span className="text-xs text-gray-400">Grid Status: {telemetry.transformerStatus}</span>
          </div>
        </div>

        <div className="p-3 border-b border-cyan-900/50 flex flex-col gap-2 bg-[#020205]">
          <button onClick={generateInsights} disabled={isAnalyzing} className="w-full p-2.5 bg-cyan-900/20 border border-cyan-800 hover:bg-cyan-800/40 text-cyan-300 text-xs font-mono rounded transition-all shadow-[0_0_10px_rgba(0,255,255,0.05)] hover:shadow-[0_0_15px_rgba(0,255,255,0.2)]">
            {isAnalyzing ? 'UPLINK IN PROGRESS...' : 'REQUEST MACRO-GRID ANALYSIS'}
          </button>
          <button onClick={() => setTourState({ active: true, step: 0 })} disabled={tourState.active} className="w-full p-2.5 bg-fuchsia-900/20 border border-fuchsia-800 hover:bg-fuchsia-800/40 text-fuchsia-300 text-xs font-mono rounded transition-all shadow-[0_0_10px_rgba(255,0,255,0.05)] hover:shadow-[0_0_15px_rgba(255,0,255,0.2)] disabled:opacity-50">
            START GUIDED TOUR
          </button>
        </div>

        <div className="flex-1 p-4 overflow-y-auto font-mono text-[11px] space-y-3 scrollbar-thin scrollbar-thumb-cyan-900 scrollbar-track-transparent">
          {logs.map((log, i) => {
            let agentColor = 'text-gray-400';
            if(log.agent === 'Orchestrator') agentColor = 'text-white';
            if(log.agent === 'Perception') agentColor = 'text-fuchsia-400';
            if(log.agent === 'Diagnostics') agentColor = 'text-green-400';
            if(log.agent === 'Action') agentColor = 'text-yellow-400';
            if(log.agent === 'Telemetry') agentColor = 'text-blue-400';
            return (
            <div key={i} className={`p-3 rounded border ${log.isAlert ? 'border-red-500/40 bg-red-500/10 text-red-200 shadow-[0_0_10px_rgba(255,0,0,0.1)]' : 'border-cyan-900/30 bg-cyan-900/5 text-cyan-100'}`}>
              <div className="flex justify-between text-[10px] mb-1.5 opacity-70">
                <span>[{log.time}]</span><span className={`font-bold ${agentColor}`}>@{log.agent}</span>
              </div>
              <div className="leading-relaxed">{log.msg}</div>
            </div>
          )})}
        </div>

        <div className="p-4 bg-[#020205] border-t border-cyan-900/50 font-mono text-[10px] text-gray-500 grid grid-cols-2 gap-3">
          <div className="flex justify-between"><span>RAW_SOLAR:</span> <span className="text-cyan-600">{telemetry.solarOutput.toFixed(1)}</span></div>
          <div className="flex justify-between"><span>RAW_WIND:</span> <span className="text-cyan-600">{telemetry.windSpeed.toFixed(1)}</span></div>
          <div className="flex justify-between"><span>RAW_BESS:</span> <span className="text-cyan-600">{telemetry.batteryCharge.toFixed(1)}</span></div>
          <div className="flex justify-between"><span>RAW_LOAD:</span> <span className="text-cyan-600">{telemetry.dataCenterLoad.toFixed(1)}</span></div>
        </div>

        <div className="p-4 bg-[#05050a] border-t border-cyan-900/50 shadow-[0_-10px_20px_rgba(0,0,0,0.5)]">
          <form onSubmit={handleCommand} className="flex gap-2">
            <input type="text" value={commandText} onChange={e => setCommandText(e.target.value)} placeholder="e.g. 'A hurricane took out sector 4'" className="flex-1 bg-black/50 border border-cyan-900/80 p-2.5 text-[11px] font-mono text-cyan-100 focus:outline-none focus:border-cyan-400 rounded transition-colors" disabled={isCommanding}/>
            <button type="submit" disabled={isCommanding || !commandText.trim()} className="px-4 py-2 bg-cyan-900/40 border border-cyan-700 hover:bg-cyan-700/60 text-cyan-300 text-[11px] rounded font-mono disabled:opacity-50 transition-colors">EXEC</button>
          </form>
        </div>
      </div>
    </div>
  );
}
