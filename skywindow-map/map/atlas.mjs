import {aerialPhoto} from '../skywindow_data/aerial-photo.mjs';
import {matchesCell, nearbySpots, searchUSCities, coordinatesFromGPS} from '../skywindow_data/spot-search.mjs';

const $ = id => document.getElementById(id);
const controls = ['bortle','parking','cell','testedCell','carrier','radius'];
const regions = {lower:[[24.3,-125],[49.4,-66]], AK:[[50.5,-190],[71.8,-130]], HI:[[18.7,-160.7],[22.6,-154.5]], all:[[18.5,-190],[71.8,-65]]};
const kinds = {campground:'Campground',state_park_reference:'State park',parking_lot:'Parking lot'};
const cellLabels = {reported_yes:'Operator reports service',reported_no:'Operator reports no service',reported_limited:'Limited or unreliable',reported_conditional:'Seasonal or conditional',unknown:'Unknown'};
const parkingLabels = {operator_allowed_24h:'Operator permits overnight parking',operator_restriction:'Operator lists a restriction',unknown:'Overnight permission unknown'};
const fmt = n => n.toLocaleString('en-US');
const el = (tag, value, cls) => {const node=document.createElement(tag);if(value!=null) node.textContent=value;if(cls) node.className=cls;return node;};
const latlng = xy => [xy[1],xy[0]];
const query=new URLSearchParams(location.search);
let baseURL=new URL(query.get('data')||'./data/',location.href);
if (!baseURL.pathname.endsWith('/')) baseURL.pathname += '/';
const resource = name => new URL(name, baseURL);
async function get(url, type='json') {
  const response=await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response[type]();
}
function external(label, url) {
  try {
    const address = new URL(url);
    if (address.protocol !== 'https:') return null;
    const a = el('a',label); a.href=address.href;a.target='_blank';a.rel='noopener noreferrer';return a;
  } catch { return null; }
}
function pinColor(b) {return b<=3?'#a9ebdc':b<=5?'#f2d8a2':'#f6a48e';}
function usableParking(p) {return p.observingParking === true || p.overnightParking === 'operator_allowed_24h';}

async function start() {
  let snapshotFallback=false;
  if(query.get('repo')&&!query.has('data')){
    const repository=query.get('repo');
    if(!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repository))throw new Error('Invalid repository name.');
    try{
      const release=await get('https://api.github.com/repos/'+repository+'/commits/skywindow-data');
      if(!/^[a-f0-9]{40}$/.test(release.sha))throw new Error('Invalid release revision.');
      baseURL=new URL('https://raw.githubusercontent.com/'+repository+'/'+release.sha+'/data/');
    }catch{snapshotFallback=true;}
  }
  const [spots,layers,manifest,states,overview] = await Promise.all([
    get(resource('spots.geojson')),get(resource('layers.json')),get(resource('manifest.json')),
    get('./skywindow_data/us-states.geojson'),get('./map/overview/index.json').catch(()=>({tiles:[]}))
  ]);
  $('release').textContent = (snapshotFallback?'Live release unavailable · bundled ':'Catalogue · ')+manifest.campgroundSourceDate;
  const map = L.map('map',{preferCanvas:true,minZoom:2,maxZoom:18,zoomControl:true});
  map.fitBounds(regions.lower,{padding:[12,16]});
  L.control.scale({imperial:false,position:'bottomright'}).addTo(map);
  map.attributionControl.setPrefix(false);
  const pane = (id,z)=>{map.createPane(id).style.cssText=`z-index:${z};pointer-events:none`;};
  pane('baseFill',215);pane('roads',235);pane('sky',270);pane('edges',350);
  L.geoJSON(states,{pane:'baseFill',interactive:false,style:{stroke:false,fillColor:'#243e42',fillOpacity:1}}).addTo(map);
  L.geoJSON(states,{pane:'edges',interactive:false,style:{color:'#a5c1b4',weight:0.7,opacity:0.7,fill:false}}).addTo(map);
  map.attributionControl.addAttribution('US outlines: <a href="https://github.com/PublicaMundi/MappingAPI">PublicaMundi</a>');
  const roads=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{pane:'roads',maxZoom:19,
    attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'});
  const model=layers.modeledZenithSkyglow;
  const local=new Set(overview.year===model.year ? overview.tiles : []);
  const ModelTiles=L.TileLayer.extend({getTileUrl(coords){
    const z=this._getZoomForUrl(), key=`${z}_${coords.x}_${coords.y}`;
    return local.has(key)?`./map/overview/${key}.png`:L.TileLayer.prototype.getTileUrl.call(this,coords);
  }});
  const glow=new ModelTiles(model.tiles,{...model.leafletOptions,maxZoom:18,pane:'sky',opacity:.67,
    attribution:'Skyglow: <a href="https://djlorenz.github.io/astronomy/lp/">D. Lorenz / EOG VIIRS</a>'});
  const classes=layers.estimatedBortle;
  const classLayer=L.layerGroup();
  for (const image of classes.images) {
    L.imageOverlay(resource(image.file).href,image.bounds,{pane:'sky',opacity:.84,interactive:false,
      attribution:'Bortle estimates: D. Lorenz / EOG VIIRS · ClearDarkSky scale'}).addTo(classLayer);
  }
  for (const [i,band] of classes.bands.entries()) {
    const item=el('span',String(band));
    item.style.borderTopColor=classes.colors[i];
    $('bandLegend').append(item);
  }
  const nasa=layers.nighttimeSatellite;
  const daily=L.tileLayer.wms(nasa.wmsGetMap.split('?')[0],{pane:'sky',layers:nasa.layer,format:'image/png',
    transparent:true,version:'1.1.1',opacity:.86,maxZoom:18,maxNativeZoom:8,attribution:'NASA GIBS / NOAA-20 VIIRS'});
  function layerNote(text) {$('layerNote').textContent=text;}
  let userLayer='glow';
  function changeLayer() {
    userLayer=$('layer').value;
    glow.remove();daily.remove();classLayer.remove();
    if (userLayer==='glow') glow.addTo(map);
    if (userLayer==='bortle') classLayer.addTo(map);
    $('bandLegend').hidden=userLayer!=='bortle';
    if (userLayer==='satellite') daily.addTo(map);
    const showRoads=userLayer==='base'||map.getZoom()>=7;
    if (showRoads&&!map.hasLayer(roads)) roads.addTo(map);
    if (!showRoads) roads.remove();
    $('ramp').hidden=$('legendLabels').hidden=userLayer!=='glow';
    $('layerTitle').textContent={glow:'Modeled skyglow',bortle:'Estimated Bortle class',satellite:'Satellite night lights',base:'Street map'}[userLayer];
    layerNote({glow:`${model.year} annual baseline`,bortle:`${classes.year} model · lower is darker`,satellite:nasa.providerDefaultDate?'NASA · '+nasa.providerDefaultDate:'NASA · latest available',base:'US observing locations'}[userLayer]);
  }
  glow.on('tileerror',()=>{if(userLayer==='glow')layerNote('Some skyglow tiles are unavailable.');});
  daily.on('tileerror',()=>{if(userLayer==='satellite')layerNote('Some NASA tiles are unavailable.');});
  $('layer').onchange=changeLayer;changeLayer();
  const points=L.layerGroup().addTo(map),originLayer=L.layerGroup().addTo(map);
  let origin=null,originLabel='',all=[],pageSize=35,cityGeneration=0,cityAbort,selectedId=null,details;
  const carrierOptions = Object.entries(manifest.cellEvidence?.spotsByCarrier ?? {})
    .sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0]));
  for(const [name] of carrierOptions){
    const option=el('option',name);option.value=name;$('carrier').append(option);
  }
  $('carrier').disabled=$('testedCell').disabled=!manifest.cellEvidence;
  function applyFilters() {
    const options={maxBortle:Number($('bortle').value),overnight:$('parking').checked,confirmedCell:$('cell').checked,carrier:$('carrier').value,testedCell:$('testedCell').checked};
    if (origin) all=nearbySpots(spots,origin,Number($('radius').value||21000),options);
    else all=spots.features.filter(f=>{
      const p=f.properties;return p.bortleEstimate<=options.maxBortle && (!options.overnight||usableParking(p))
        && matchesCell(p,options);
    }).map(feature=>({feature,distanceKm:null})).sort((a,b)=>a.feature.properties.name.localeCompare(b.feature.properties.name));
    originLayer.clearLayers();
    if (origin) {
      L.circleMarker(latlng(origin),{radius:7,color:'#fff',fillColor:'#498ac8',fillOpacity:1,weight:2}).addTo(originLayer)
        .bindTooltip(el('span',originLabel));
      if ($('radius').value) L.circle(latlng(origin),{radius:Number($('radius').value)*1000,color:'#9fdcc3',weight:1,fillOpacity:.025,interactive:false}).addTo(originLayer);
    }
    if (selectedId&&!all.some(x=>x.feature.id===selectedId)) closeDetail();
    pageSize=35;drawViewport();
  }
  function notifyHost(type, payload) {
    const message={type,...payload};
    window.dispatchEvent(new CustomEvent(type,{detail:message}));
    if(window.parent!==window)window.parent.postMessage(message,window.location.origin);
  }
  const pickerEnabled=new URLSearchParams(location.search).get('pick')==='1';
  $('pinPicker').hidden=!pickerEnabled;
  let picking=false,draftMarker;
  function finishPick() {
    picking=false;$('pinEntry').hidden=true;$('startPin').hidden=false;
    $('pinCoords').value='';map.getContainer().style.cursor='';
    if(draftMarker){draftMarker.remove();draftMarker=null;}
  }
  function placeDraft(lat,lon) {
    if(draftMarker)draftMarker.remove();
    draftMarker=L.circleMarker([lat,lon],{radius:10,color:'#fff',weight:3,fillColor:'#c15e42',fillOpacity:.95}).addTo(map);
    $('pinCoords').value=lat.toFixed(6)+', '+lon.toFixed(6);
  }
  $('startPin').onclick=()=>{
    if(!pickerEnabled)return;
    picking=true;$('pinEntry').hidden=false;$('startPin').hidden=true;map.getContainer().style.cursor='crosshair';
    $('status').textContent='Click the map or enter coordinates for the new spot.';
  };
  $('cancelPin').onclick=()=>{finishPick();$('status').textContent='';};
  map.on('click',e=>{if(picking)placeDraft(e.latlng.lat,e.latlng.wrap().lng);});
  $('confirmPin').onclick=()=>{
    if(!picking)return;
    const parts=$('pinCoords').value.trim().replaceAll('−','-').split(',').map(v=>v.trim());
    const [lat,lon]=parts.map(Number);
    if(parts.length!==2||parts.some(v=>!v)||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180){
      $('status').textContent='Enter valid latitude, longitude.';return;
    }
    finishPick();notifyHost('skywindow:location-picked',{coordinates:[lon,lat]});
    $('status').textContent='Location selected: '+lat.toFixed(5)+', '+lon.toFixed(5)+'.';
  };
  function closeDetail(){selectedId=null;$('detail').hidden=true;}
  $('closeDetail').onclick=closeDetail;
  document.addEventListener('keydown',event=>{if(event.key==='Escape')closeDetail();});
  async function showSpot(row,focus=false) {
    const {feature,distanceKm}=row, p=feature.properties;
    if(focus)map.setView(latlng(feature.geometry.coordinates),Math.max(10,map.getZoom()),{animate:false});
    selectedId=feature.id;$('detail').hidden=false;
    const body=$('detailBody');
    body.replaceChildren(el('small',`${p.state} · ${kinds[p.kind]||p.kind}`),el('h2',p.name));
    const list=el('dl');
    function fact(name,value){list.append(el('dt',name),el('dd',value));}
    fact('Est. Bortle',p.bortleEstimate);
    fact('24h observing',usableParking(p)?'Operator verified':p.overnightParking==='operator_restriction'?'Restriction reported':'Unverified');
    fact('Park cell report',cellLabels[p.cell]||'Unknown');
    if(distanceKm!=null)fact('From origin',distanceKm.toFixed(1)+' km');
    const [lon,lat]=feature.geometry.coordinates;fact('GPS',lat.toFixed(5)+', '+lon.toFixed(5));
    body.append(list);
    notifyHost('skywindow:spot-selected',{id:feature.id,coordinates:[lon,lat]});
    if(!details)details=get(resource('spots.ndjson'),'text').then(t=>new Map(t.trim().split(/\r?\n/).map(line=>{const d=JSON.parse(line);return[d._id,d];}))).catch(e=>{details=null;throw e;});
    let d;try{d=(await details).get(feature.id);}catch{if(selectedId===feature.id)body.append(el('small','Additional spot details are unavailable.'));return;}
    if(!d||selectedId!==feature.id)return;
    if(d.cellEvidence && manifest.cellEvidence){
      const evidence=d.cellEvidence, meta=manifest.cellEvidence;
      const carriers=Object.entries(evidence.carriers);
      fact('Modeled outdoors', carriers.length ? carriers.map(([name,tech])=>name+' ('+tech.join(', ')+')').join(' · ') : 'No matching carrier filing in this hexagon');
      fact('Carrier layer updated', meta.fccLayerEdited);
      const quarters=Object.entries(evidence.mobileTests);
      const total=quarters.reduce((n,[,count])=>n+count,0);
      fact('Mobile speed tests', total ? fmt(total)+' in this tile · latest '+quarters.at(-1)[0] : 'No published tests in this tile');
      fact('Test window',meta.ooklaQuarters[0]+' – '+meta.ooklaQuarters.at(-1));
      if(p.cell==='reported_no' && (carriers.length || total)){
        body.append(el('p','The park reports no service at this site. The carrier and test data describe the surrounding area.'));
      }
      if(total)body.append(el('small','Tests can come from anywhere in the tile. The dataset does not identify the tested carrier.'));
    }
    if(d.parkingCapacity>0)fact('Lot capacity',fmt(d.parkingCapacity)+' spaces');
    if(p.standardHours24h===true)fact('Posted hours','24 hours, seven days');
    if(d.observingAccess)body.append(el('p',d.observingAccess.scope));
    if(d.cell.operatorNote)body.append(el('p',d.cell.operatorNote));
    if(d.sharedSourceCoordinate)body.append(el('small','Several records share this location reference.'));
    const aerial=d.kind==='campground'?aerialPhoto(d.location.coordinates[1],d.location.coordinates[0]):null;
    const photos=d.photos?.length?d.photos.slice(0,2):aerial?[aerial]:[];
    if(photos.length){
      const gallery=el('div',null,'images');
      for(const photo of photos){
        const a=external('',photo.url); if(!a)continue;
        const fig=el('figure'),img=el('img'),caption=el('figcaption');
        const show=p=>{
          const title=p.kind==='aerial_reference'?'Aerial view':p.kind==='night_reference'?'Night-sky reference':p.kind==='location_reference'?'Location reference':'Operator photo';
          caption.textContent=[title,p.credit].filter(Boolean).join(' · ');
          img.alt=p.caption||d.name; a.href=p.url; img.src=p.url;
        };
        img.loading='lazy';
        img.onerror=()=>{
          if(aerial && img.src!==aerial.url && photo===photos[0])show(aerial);
          else {img.hidden=true;a.textContent='View image at source';}
        };
        show(photo);a.append(img);fig.append(a,caption);gallery.append(fig);
      }body.append(gallery);
    }
    const notes=el('details');notes.append(el('summary','Access notes and sources'));
    notes.append(el('p',parkingLabels[p.overnightParking]||'Overnight permission unknown'));
    if(d.operatorNotes)notes.append(el('p',d.operatorNotes));
    if(d.fees?.length)notes.append(el('p',d.fees.slice(0,3).map(f=>f.title+' · $'+f.cost).join(' / ')));
    const urls=new Set();
    for(const [title,url] of [['Observing policy',d.observingAccess?.source],['Operator page',d.operatorPage],['Location source',d.source],['Reception source',d.cell.operatorPage||d.cell.source],['FCC carrier data (Esri Living Atlas)',manifest.cellEvidence?.fccSource],['Speedtest by Ookla · CC BY-NC-SA 4.0',manifest.cellEvidence?.ooklaSource]]){
      if(!url||urls.has(url)||url.includes('developer.nps.gov'))continue;
      const a=external(title,url);if(a){notes.append(a);urls.add(url);}
    }
    body.append(notes);
  }
  function renderList(rows) {
    const container=$('results');container.replaceChildren();$('count').textContent=fmt(rows.length);
    if(!rows.length) container.append(el('p',all.length?'No matching spots in this view. Zoom out or choose another region.':'No spots meet these filters. Widen the radius or clear a filter.','empty'));
    const fragment=document.createDocumentFragment();
    for (const row of rows.slice(0,pageSize)) {
      const p=row.feature.properties,b=el('button',null,'result');
      b.append(el('strong',p.name),el('small',[p.state,'Est. Bortle '+p.bortleEstimate,row.distanceKm==null?kinds[p.kind]:row.distanceKm.toFixed(1)+' km'].join(' · ')));
      b.onclick=()=>showSpot(row,true);fragment.append(b);
    }
    container.append(fragment);$('more').hidden=rows.length<=pageSize;
  }
  function drawViewport() {
    points.clearLayers();
    const bounds=map.getBounds();
    const visible=all.filter(x=>bounds.contains(latlng(x.feature.geometry.coordinates)));
    renderList(visible);
    const groups=new Map();
    for(const row of visible){
      const pos=latlng(row.feature.geometry.coordinates),pixel=map.latLngToContainerPoint(pos);
      const grouped=map.getZoom()<9 && visible.length>70;
      const key=grouped?Math.floor(pixel.x/52)+':'+Math.floor(pixel.y/52):row.feature.id;
      if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);
    }
    for(const rows of groups.values()){
      if(rows.length===1){
        const row=rows[0],p=row.feature.properties;
        L.circleMarker(latlng(row.feature.geometry.coordinates),{radius:6,color:'#142e31',fillColor:pinColor(p.bortleEstimate),weight:1.2,fillOpacity:.98})
          .addTo(points).bindTooltip(el('span',p.name)).on('click',e=>{if(picking){placeDraft(e.latlng.lat,e.latlng.wrap().lng);}else{showSpot(row);}});
      }else{
        const bounds=L.latLngBounds(rows.map(r=>latlng(r.feature.geometry.coordinates)));
        const size=Math.min(40,25+Math.log2(rows.length)*2);
        L.marker(bounds.getCenter(),{title:fmt(rows.length)+' spots',icon:L.divIcon({className:'cluster-icon',html:'<span>'+fmt(rows.length)+'</span>',iconSize:[size,size]})})
          .addTo(points).on('click',()=>map.fitBounds(bounds.pad(.15),{maxZoom:Math.min(11,map.getZoom()+3),animate:false}));
      }
    }
  }
  map.on('moveend',()=>{pageSize=35;drawViewport();});
  map.on('zoomend',()=>{if(userLayer!=='base'){if(map.getZoom()>=7)roads.addTo(map);else roads.remove();}});
  $('more').onclick=()=>{pageSize+=35;drawViewport();};
  function frameOrigin(){
    if(!origin||!$('radius').value)return;
    const bounds=L.latLng(latlng(origin)).toBounds(Number($('radius').value)*2000);
    map.fitBounds(bounds,{padding:[16,16],maxZoom:12,animate:false});
  }
  function chooseOrigin(xy,label){
    origin=xy;originLabel=label;$('origin').value=label;$('cities').replaceChildren();
    $('radius').disabled=false;if(!$('radius').value)$('radius').value='100';
    $('region').selectedIndex=-1;$('status').textContent='Distances from '+label+'.';
    applyFilters();frameOrigin();
  }
  $('searchForm').onsubmit=async event=>{
    event.preventDefault();const gen=++cityGeneration;cityAbort?.abort();cityAbort=new AbortController();
    $('cities').replaceChildren();const q=$('origin').value.trim().replaceAll('−','-');
    const match=q.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))$/);
    if(match){const lat=Number(match[1]),lon=Number(match[2]);if(Math.abs(lat)<=90&&Math.abs(lon)<=180)chooseOrigin([lon,lat],q);else $('status').textContent='Enter valid latitude, longitude.';return;}
    if(q.length<2){$('status').textContent='Enter a city name or latitude, longitude.';return;}
    $('status').textContent='Searching cities…';
    try{
      const matches=await searchUSCities(q,{signal:cityAbort.signal});if(gen!==cityGeneration)return;
      if(matches.length===1){const c=matches[0];chooseOrigin(c.coordinates,c.name+', '+c.state);return;}
      $('status').textContent=matches.length?'Choose a city.':'No city found. Try a city and state or enter coordinates.';
      for(const c of matches){const b=el('button',c.name+', '+c.state,'city');b.onclick=()=>chooseOrigin(c.coordinates,b.textContent);$('cities').append(b);}
    }catch{if(gen===cityGeneration)$('status').textContent='City lookup is unavailable. Enter coordinates or use GPS.';}
  };
  $('gps').onclick=()=>{
    const gen=++cityGeneration;cityAbort?.abort();$('cities').replaceChildren();
    if(!navigator.geolocation){$('status').textContent='GPS is unavailable. Enter a city or coordinates.';return;}
    $('status').textContent='Requesting your location…';
    navigator.geolocation.getCurrentPosition(pos=>{if(gen===cityGeneration)chooseOrigin(coordinatesFromGPS(pos),'My location');},
      ()=>{if(gen===cityGeneration)$('status').textContent='GPS unavailable or permission denied. Enter a city or coordinates.';},
      {timeout:12000,maximumAge:60000});
  };
  function clearOrigin(){cityGeneration++;cityAbort?.abort();origin=null;originLabel='';$('origin').value='';$('cities').replaceChildren();$('radius').value='';$('radius').disabled=true;$('status').textContent='';}
  function regionView(){clearOrigin();closeDetail();applyFilters();map.fitBounds(regions[$('region').value],{padding:[12,12],animate:false});}
  $('region').onchange=regionView;
  $('reset').onclick=()=>{$('bortle').value=9;$('parking').checked=$('cell').checked=$('testedCell').checked=false;$('carrier').value='';$('region').value='lower';regionView();};
  controls.forEach(id=>$(id).onchange=()=>{closeDetail();applyFilters();if(id==='radius')frameOrigin();});
  applyFilters();
}
start().catch(e=>{$('count').textContent='—';$('status').textContent='Could not load map data. Serve this folder over HTTP and check the data URL.';console.error(e);});
