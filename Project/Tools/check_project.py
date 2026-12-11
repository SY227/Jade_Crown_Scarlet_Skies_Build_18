#!/usr/bin/env python3
"""Check installed Xcode references, free campaign access and the actual offline game bundle."""
import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import plistlib
import re
import struct
import sys
import fractions
import zlib
import xml.etree.ElementTree as ET

PROJECT = Path(__file__).resolve().parents[1]
BUNDLE = 'SY0227.Jade-Crown--Scarlet-Skies'
APP = 'JadeCrownScarletSkies'


def need(condition, message):
    if not condition:
        raise ValueError(message)


def openstep(path):
    source = path.read_text(encoding='utf-8')
    source = source.removeprefix('// !$*UTF8*$!') if hasattr(source, 'removeprefix') else source.replace('// !$*UTF8*$!', '', 1)
    tokens = iter(re.findall(r'"(?:\\.|[^"\\])*"|[{}()=;,]|[^\s{}()=;,]+', source))
    current = next(tokens)

    def take(expect=None):
        nonlocal current
        if expect is not None:
            need(current == expect, 'Malformed Xcode project near ' + str(current))
        previous = current
        current = next(tokens, None)
        return previous

    def value():
        if current == '{':
            take('{')
            out = {}
            while current != '}':
                k = value()
                take('=')
                need(k not in out, 'Duplicate OpenStep key ' + k)
                out[k] = value()
                take(';')
            take('}')
            return out
        if current == '(':
            take('(')
            out = []
            while current != ')':
                out.append(value())
                if current == ',':
                    take(',')
                else:
                    need(current == ')', 'Expected Xcode array closing')
            take(')')
            return out
        t = take()
        need(t is not None, 'Truncated Xcode project')
        return json.loads(t) if t.startswith('"') else t

    result = value()
    need(current is None, 'Unexpected trailing Xcode project data')
    return result


def assignment(path, variable):
    text = path.read_text(encoding='utf-8').strip()
    marker = re.match(r'window\.' + re.escape(variable) + r'\s*=\s*', text)
    need(marker, 'Missing data global ' + variable)
    return json.loads(text[marker.end():].rstrip(';'))


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ('script', 'img') and a.get('src'):
            self.links.append(a['src'])
        if tag == 'link' and a.get('href'):
            self.links.append(a['href'])


def leaves(data):
    if isinstance(data, str):
        yield data
    elif isinstance(data, list):
        for v in data:
            yield from leaves(v)
    elif isinstance(data, dict):
        for v in data.values():
            yield from leaves(v)


def inspect_png(path):
    data = path.read_bytes()
    need(data[:8] == b'\x89PNG\r\n\x1a\n', 'Invalid PNG signature: ' + path.name)
    pos = 8
    size = None
    animation = None
    delays = []
    pixel_data = False
    ended = False
    while pos < len(data):
        need(len(data) - pos >= 12, 'Truncated PNG: ' + path.name)
        count = struct.unpack_from('>I', data, pos)[0]
        kind = data[pos + 4:pos + 8]
        end = pos + count + 12
        need(end <= len(data), 'Truncated PNG chunk: ' + path.name)
        payload = memoryview(data)[pos + 8:end - 4]
        actual = zlib.crc32(payload, zlib.crc32(kind))
        need(actual == struct.unpack_from('>I', data, end - 4)[0], 'PNG checksum mismatch: ' + path.name)
        if pos == 8:
            need(kind == b'IHDR' and count == 13, 'Missing PNG header: ' + path.name)
            size = struct.unpack_from('>II', payload)
            need(all(size), 'Empty PNG dimensions: ' + path.name)
        if kind == b'IDAT' and count:
            pixel_data = True
        elif kind == b'acTL':
            need(count == 8 and not pixel_data and animation is None, 'Invalid APNG header: ' + path.name)
            animation = struct.unpack('>II', payload)
        elif kind == b'fcTL':
            need(animation is not None and count == 26, 'Invalid APNG frame: ' + path.name)
            numerator, denominator = struct.unpack_from('>HH', payload, 20)
            delays.append(fractions.Fraction(1000 * numerator, denominator or 100))
        elif kind == b'IEND':
            need(count == 0 and end == len(data), 'Invalid PNG ending: ' + path.name)
            ended = True
        pos = end
    need(pixel_data and ended, 'Incomplete PNG pixels: ' + path.name)
    return size, animation, delays


def jpeg_size(path):
    with path.open('rb') as src:
        need(src.read(2) == bytes.fromhex('ffd8'), 'Invalid JPEG: '+path.name)
        while src.read(1) == b'\xff':
            kind = src.read(1)
            while kind == b'\xff':
                kind = src.read(1)
            if not kind or kind in (b'\xd9', b'\xda'):
                break
            size = int.from_bytes(src.read(2), 'big')
            need(size >= 2, 'Invalid JPEG segment: '+path.name)
            if kind in (b'\xc0', b'\xc1', b'\xc2'):
                header = src.read(5)
                need(len(header) == 5, 'Incomplete JPEG dimensions: '+path.name)
                height,width = struct.unpack('>HH',header[1:5])
                return (width,height)
            src.seek(size-2, 1)
    raise ValueError('Missing JPEG frame header: '+path.name)


def motion_size(path):
    with path.open('rb') as src:
        header = src.read(26)
    need(len(header) == 26 and header[:8] == bytes.fromhex('89504e470d0a1a0a')
         and header[8:16] == bytes.fromhex('0000000d49484452') and header[24:26] == bytes((8, 6)),
         'Motion sheet must be an 8-bit RGBA PNG: ' + path.name)
    return struct.unpack('>II', header[16:24])


def validate_motion(game, ordinary_ids, paths):
    atlas = assignment(game/'data/guardian-atlas13.js', 'SkiesGuardianAtlases')
    need(set(atlas) == {f'B{i:02}' for i in range(1,49)}, 'Incomplete guardian motion registry')
    images = {f'assets/spirit-motion/{actor}.png' for actor in ordinary_ids}
    for actor, entry in atlas.items():
        expected = f'assets/guardian-motion/{actor}.png'
        need(entry['url'] == expected, 'Wrong guardian sheet: '+actor)
        tile_w,tile_h = entry['tile']
        need(motion_size(game/expected) == (tile_w*6, tile_h*7), 'Guardian animation grid differs from its frames: '+actor)
        images.add(expected)
    motion_folders = [game/'assets/spirit-motion', game/'assets/guardian-motion']
    shipped = {p.relative_to(game).as_posix() for folder in motion_folders for p in folder.iterdir() if p.is_file()}
    for asset in (game/'assets').rglob('*'):
        if asset.is_file():
            with asset.open('rb') as src:
                signature = src.read(12)
            need(not (signature[:4] == b'RIFF' and signature[8:] == b'WEBP'),
                 'Unexpected legacy WebP payload in the game bundle: ' + str(asset.relative_to(game)))
    need(shipped == images, 'Unexpected or missing deployed motion sheet: '+', '.join(sorted(shipped ^ images)))
    hashes = set()
    for image in sorted(images):
        path = game/image
        width,height = motion_size(path)
        need(width > 0 and height > 0 and width <= 4096 and height <= 4096, 'Invalid atlas extent: '+image)
        need(width * height * 4 <= 24 * 1024**2, 'Motion atlas exceeds stage texture budget: '+image)
        if image.startswith('assets/spirit-motion/'):
            need((width,height) == (576,576), 'Spirit motion must contain sixteen registered 144px cells: '+image)
        hashes.add(hashlib.sha256(path.read_bytes()).digest())
    need(len(hashes) == len(images), 'Two enemy identities share the same motion artwork')
    paths.update(images)


def validate_game_art(game, paths):
    assets = game / 'assets'
    gallery = json.loads((assets / 'blender/index.json').read_text())['items']
    turns = {row['turntablePath']: row for row in gallery}
    need(len(gallery) == len(turns) == 7, 'Expected seven distinct animated gallery objects')
    pngs = sorted(assets.rglob('*.png'))
    need(pngs, 'No bundled PNG art found')
    observed_turns = set()
    for file in pngs:
        item = file.relative_to(game).as_posix()
        size, animation, delays = inspect_png(file)
        if item in turns:
            row = turns[item]
            need(animation is not None, 'Turntable has no animation: ' + item)
            need(tuple(row['turntableSize']) == size and animation == (row['turntableFrames'], 0)
                 and len(delays) == animation[0] and all(t > 0 for t in delays)
                 and sum(delays) == row['turntableDurationMs'], 'Invalid turntable timing or dimensions: ' + item)
            observed_turns.add(item)
    need(observed_turns == set(turns), 'Gallery animation file missing')
    for row in gallery:
        still = row['path']
        need((game / still).is_file() and (game / still).name == row['file']
             and Path(row['turntablePath']).name == row['turntableFile'], 'Invalid gallery image links for ' + row['id'])
    return len(pngs), len(turns)


def score_info(path):
    # First metadata block must be the standard 34-byte FLAC STREAMINFO block.
    with path.open('rb') as soundtrack:
        head = soundtrack.read(42)
    need(len(head) == 42 and head[:4] == b'fLaC' and (head[4] & 0x7f) == 0
         and int.from_bytes(head[5:8], 'big') == 34, 'Invalid lossless soundtrack: ' + path.name)
    info = int.from_bytes(head[18:26], 'big')
    rate, channels, bits, frames = info >> 44, ((info >> 41) & 7) + 1, ((info >> 36) & 31) + 1, info & ((1 << 36) - 1)
    need(frames > 0 and rate > 0 and any(head[26:42]), 'Missing PCM length or digest: ' + path.name)
    return rate, channels, bits, frames


def verify_battle_score(game, assets, paths):
    score = assignment(game/'data/battle-score16.js', 'SCARLET_BATTLE_SCORE')
    cues = score['cues']
    need(set(cues) == {str(i) for i in range(1,25)}, 'Expected 24 campaign music positions')
    unique = set()
    supplied = 0
    for i in range(1,25):
        cue = cues[str(i)]
        region = (i-1)//3+1
        role = ('flight','guardian','finale')[(i-1)%3]
        url = cue['url']
        need(cue['id']==i and cue['region']==region and cue['role']==role, 'Unexpected cue assignment at '+str(i))
        need(isinstance(cue['title'], str) and cue['title'].strip() and isinstance(cue['zhHant'], str) and cue['zhHant'].strip(),
             'Missing bilingual cue title '+str(i))
        need(isinstance(url,str) and re.fullmatch(r'assets/score/[A-Za-z0-9_]+\.flac',url) and url not in unique,'Duplicate/invalid cue '+str(i))
        unique.add(url)
        rate, channels, bits, frames = score_info(game/url)
        need((rate,channels,bits) == (32000,2,16), 'Expected 32 kHz, stereo 16-bit lossless recording: '+url)
        duration = frames / rate
        need(abs(duration-cue['duration'])<=1/rate and 0<=cue['loopStart']<cue['loopEnd']<=duration+1e-9,
             'Invalid playable loop region for '+url)
        need(len(cue['entries'])==6 and cue['entries'][0]==0 and len(set(cue['entries']))==6
             and all(0<=entry<duration for entry in cue['entries']),'Invalid regional cue entrance offsets: '+url)
        if cue['source']=='supplied':
            supplied+=1
        else:
            need(cue['source']=='legacy' and i==23, 'Unrecognized soundtrack source: '+url)
        paths.add(url)
    transitions = set(assets['bridges'].values())
    need(len(transitions) == 8 and all(leaf.endswith('.flac') for leaf in transitions),
         'Expected eight regional transition recordings')
    for leaf in transitions:
        score_info(game/leaf)
    need((unique | transitions) == {p.relative_to(game).as_posix() for p in (game/'assets/score').iterdir() if p.is_file()},
         'Additional or missing deployed score recordings')
    need('assets/score/X08_first_ferry_dawn.flac' in paths and 23<=supplied<=24,'Missing first-ferry ending or incomplete submitted score')
    print(f'Checked {supplied} supplied battle masters, {24-supplied} retained regional cues, and 24 playable loop regions.')


def validate(root):
    game = root/'Web'
    project = root/(APP + '.xcodeproj')
    document = openstep(project/'project.pbxproj')
    objects = document['objects']
    main = objects[document['rootObject']]
    targets = {objects[k]['name']:objects[k] for k in main['targets']}
    need(len(targets) == 3 and APP in targets, 'Expected application and both native test targets')
    allrefs = set(re.findall(r'"([A-F0-9]{24})"', (project/'project.pbxproj').read_text()))
    need(allrefs == set(objects), 'One or more Xcode object references are unresolved')
    app = targets[APP]
    for target in targets.values():
        need(objects[target['buildConfigurationList']]['isa']=='XCConfigurationList','Missing target configuration')
    configs = [objects[q]['buildSettings'] for q in objects[app['buildConfigurationList']]['buildConfigurations']]
    need(all(s['PRODUCT_BUNDLE_IDENTIFIER']==BUNDLE for s in configs), 'App ID differs from the starter project')
    build_refs = {}
    for phase_id in app['buildPhases']:
        phase = objects[phase_id]
        build_refs[phase['isa']] = [objects[objects[f]['fileRef']] for f in phase['files']]
    resources = build_refs['PBXResourcesBuildPhase']
    need(any(x.get('path')=='Web' and x.get('lastKnownFileType')=='folder' for x in resources),'Web must be copied as a folder reference')
    need(any(x.get('path')=='App/PrivacyInfo.xcprivacy' for x in resources),'Missing privacy resource')
    need(all(s.get('CURRENT_PROJECT_VERSION') == '18' and s.get('INFOPLIST_KEY_UILaunchStoryboardName') == 'FlightLaunch' for s in configs),
         'Expected Build 18 with the painted launch screen in both app configurations')
    need(any(x.get('path') == 'App/FlightLaunch.storyboard' for x in resources),'Missing compiled launch screen resource')
    launch = ET.parse(root/'App/FlightLaunch.storyboard')
    launch_art = launch.find('.//imageView[@image="LaunchSky"]')
    need(launch_art is not None and launch_art.get('contentMode') == 'scaleAspectFill', 'Unexpected native launch art framing')
    root_id = launch.find('.//viewController/view').get('id')
    anchored = {c.get('firstAttribute') for c in launch.findall('.//constraint')
                if c.get('firstItem') == launch_art.get('id') and c.get('secondItem') == root_id
                and c.get('firstAttribute') == c.get('secondAttribute') and c.get('constant','0') == '0'}
    need({'top','bottom','leading','trailing'} <= anchored, 'Launch artwork must fill the native viewport')
    sky = root/'App/Assets.xcassets/LaunchSky.imageset'
    launchfile = json.loads((sky/'Contents.json').read_text())['images'][0]['filename']
    need((sky/launchfile).read_bytes() == (game/'assets/brand/title-portrait.jpg').read_bytes(),
         'Launch and menu portrait illustrations differ')

    portrait = game/'assets/brand/title-portrait.jpg'
    width,height = jpeg_size(portrait)
    need(width >= 750 and 2.0 < height/width < 2.3, 'Opening painting must be authored for a tall iPhone')
    wide = game/'assets/brand/title-landscape.jpg'
    wide_w,wide_h = jpeg_size(wide)
    need(wide_w >= 1280 and wide_w > wide_h, 'Missing landscape opening composition')
    need(portrait.read_bytes() == (game/'assets/story10/title.jpg').read_bytes(), 'Menu and launch composition differ')

    need(not list(root.rglob('*.storekit')), 'Free campaign must ship without a store fixture')
    need('com.apple.InAppPurchase' not in (project/'project.pbxproj').read_text(),
         'Free game unexpectedly declares an in-app purchase capability')
    native_sources = '\n'.join(p.read_text() for p in (root/'App').glob('*.swift'))
    need('import StoreKit' not in native_sources, 'Native game unexpectedly includes a purchase client')
    for obj in objects.values():
        if obj['isa']=='PBXFileReference' and obj.get('sourceTree')=='<group>':
            need((root/obj['path']).exists(),'Missing project file '+obj['path'])
    scheme=ET.parse(project/'xcshareddata/xcschemes'/f'{APP}.xcscheme')
    actual_tests = {ref.find('BuildableReference').get('BlueprintName')
                    for ref in scheme.findall('./TestAction/Testables/TestableReference') if ref.get('skipped') == 'NO'}
    need(actual_tests == {APP+'Tests', APP+'UITests'}, 'Shared scheme must run both native test targets')
    need(scheme.find('.//StoreKitConfigurationFileReference') is None, 'Unexpected store fixture in the game scheme')
    privacy=plistlib.loads((root/'App/PrivacyInfo.xcprivacy').read_bytes())
    need(privacy['NSPrivacyTracking'] is False, 'Unexpected tracking declaration')
    need(any(x['NSPrivacyAccessedAPIType']=='NSPrivacyAccessedAPICategoryUserDefaults' and 'CA92.1' in x['NSPrivacyAccessedAPITypeReasons'] for x in privacy['NSPrivacyAccessedAPITypes']),'Missing app-owned local preferences declaration')
    policy=(game/'privacy.html').read_text(encoding='utf-8')
    need('mailto:support@foxforgestudio.ai' in policy and 'zh-Hant' in policy and 'privacy.html' in (game/'ui.js').read_text(),
         'The in-app bilingual privacy and support page must be linked and bundled')
    need('火鳳：突破天際' in (root/'App/zh-Hant.lproj/InfoPlist.strings').read_text(),'Chinese Home Screen name missing')
    icon=(root/'App/Assets.xcassets/AppIcon.appiconset/AppIcon.png').read_bytes()
    need(icon[:8]==b'\x89PNG\r\n\x1a\n' and struct.unpack('>II',icon[16:24])==(1024,1024) and icon[25] in (0,2,3),'App icon must be opaque 1024×1024 PNG')
    parser=Assets();parser.feed((game/'index.html').read_text())
    for link in parser.links:
        need('://' not in link and (game/link).is_file(),'Missing or external boot dependency: '+link)
    for sheet in game.rglob('*.css'):
        for reference in re.findall(r'url\(\s*([^)]*)\)', sheet.read_text(encoding='utf-8'), re.I):
            reference = reference.strip().strip("\"'")
            if reference.startswith(('data:', '#')):
                continue
            resource = (sheet.parent / reference).resolve()
            need('://' not in reference and game.resolve() in resource.parents and resource.is_file(),
                 'Missing or external stylesheet resource in ' + sheet.name + ': ' + reference)
    entry=(game/'index.html').read_text()
    scripts=re.findall(r'<script\s+src=["\']([^"\']+)["\']',entry)
    dependencies=('data/battle-score16.js','battle-score.js','data/cast10.js','data/routes10.js','data/quest10.js','flyover.js','spirit-motion.js','data/guardian-atlas13.js','guardian-motion.js','flight-impact.js','flight-foley-bank.js','flight-sound.js')
    need('flight.js' in scripts and all(script in scripts and scripts.index(script)<scripts.index('flight.js')
         for script in dependencies), 'Flight presentation modules must load before the flight screen')
    for earlier, later in [('data/cast10.js','data/encounters18.js'),('data/encounters18.js','flight.js'),
                           ('data/route-actions17.js','engine.js'),('journey-record.js','ui.js')]:
        need(earlier in scripts and later in scripts and scripts.index(earlier)<scripts.index(later),
             'Flight dependency must load in order: '+earlier+' before '+later)
    data=assignment(game/'data/content.js','SKIES_DATA')
    story,stages=data['stages'],data['campaign']['stages']
    wanted=['S'+str(n).zfill(2) for n in range(1,49)]
    need([s['id'] for s in stages]==wanted and [s['stage_id'] for s in story]==wanted,'Campaign stages must be ordered S01–S48')
    need(data['campaign'].get('access')=='free' and 'campaignPurchaseUnlocks' not in data['campaign'],
         'All 48 stages must be available through offline progression')
    gear_ids={f'G{i:02d}' for i in range(1,41)}
    items=data['gear']['items']
    need(len(items)==40 and {item['id'] for item in items}==gear_ids, 'Missing or duplicate equipment IDs')
    need({drop['gearId'] for stage in stages for drop in stage['equipmentDrops']}==gear_ids, 'Equipment cannot be encountered on a route')
    need(len(data['roster']['bosses'])==48 and len(data['roster']['regularEnemies'])==72 and len(data['roster']['cast'])==7,'Incomplete cast, boss, enemy or equipment registry')
    need(all(stages[j]['previousStage']==stages[j-1]['id'] for j in range(1,48)),'Stage progression gap')
    manifest=assignment(game/'data/assets.js','SKIES_ASSETS')
    need('stageCards' not in manifest and 'scenes' not in manifest and not (game/'assets/cards').exists()
         and not list((game/'assets/scenes').glob('S[0-9][0-9].png')), 'Unused predecessor stills in the app bundle')
    regions={f'R{i:02d}' for i in range(1,9)}
    need(not any(k in manifest for k in ('exits','openings','transit','enemyPoses','overflight','overflightGround',
                                         'overflightClouds','overflightSky','overflightBanks')),
         'Inactive predecessor artwork remains registered')
    need(not any((game/'assets'/d).exists() for d in ('exits','openings','terrain','enemy-poses','overflight')),
         'Inactive predecessor artwork remains in the iOS bundle')
    need(set(manifest['regions']) == regions, 'Missing campaign-map artwork for a region')
    need(set(manifest.get('combatArt',{})) == {'bow','fan','brush','drum','chakram','shears','clapper','swallow','phoenix'},
         'Flight casting art does not cover the nine attack silhouettes')
    need(set(manifest['gear'])==gear_ids, 'Equipment art registry differs from campaign items')
    ordinary = data['roster']['regularEnemies']
    ordinary_ids = {f'E{i:02d}' for i in range(1, 25)} | {f'L{i:02d}' for i in range(1, 49)}
    formation_ids = {event['actor'] for stage in stages for event in stage['events'] if event['kind'] == 'formation'}
    need({actor['id'] for actor in ordinary} == formation_ids == set(manifest['enemies']) == ordinary_ids,
         'Ordinary enemy catalog, deployed formations and flight artwork must agree')
    for actor in ordinary:
        need(all(isinstance(actor.get(key), str) and actor[key].strip()
                 for key in ('en','zhHant','tell','tell_hant','counter','counter_hant')),
             'Incomplete bilingual field guide entry for ' + actor['id'])
    paths={p for p in leaves(manifest) if p.startswith('assets/')}
    for path in sorted(paths):
        need((game/path).is_file(),'Missing offline art or sound: '+path)
    cast = assignment(game/'data/cast10.js','SkiesCast10')
    need(set(cast) == set(wanted), 'Each stage requires a distinct named cast')
    for kind in ('boss','minion'):
        actors = [cast[s][kind] for s in wanted]
        need(len({a['en'] for a in actors})==48 and len({a['zh'] for a in actors})==48,
             'Repeating stage cast names in '+kind)
        need(all((game/a['art']).is_file() for a in actors), 'Missing stage cast artwork in '+kind)
        need(len({hashlib.sha256((game/a['art']).read_bytes()).digest() for a in actors})==48, 'Repeated stage cast artwork in '+kind)
        paths.update(a['art'] for a in actors)
    route_atlas = assignment(game/'data/routes10.js','SkiesRouteAtlas')
    quests = assignment(game/'data/quest10.js','SkiesQuest10')
    need(set(route_atlas)==set(quests)==set(wanted), 'All routes require a place and a story task')
    for i,st in enumerate(stages):
        stage_id = st['id']
        route, quest, actors = route_atlas[stage_id], quests[stage_id], cast[stage_id]
        for label in (route['location'],route['landmark'],quest['action'],quest['name']):
            need(all(label.get(locale,'').strip() for locale in ('en','zh_hant')), 'Missing translation in '+stage_id)
        need(route['art'].endswith(f'stage-{i+1:02}.jpg') and route['surface'].endswith(f'floor-{i+1:02}.jpg')
             and route['edge'].endswith(f'edge-{i+1:02}.png') and quest['art'].endswith(stage_id+'.png'),
             'Location, foreground and objective registrations disagree in '+stage_id)
        need(manifest['bosses'].get(st['bossId'])==actors['boss']['art']
             and manifest['enemies'].get(st['leadEnemyId'])==actors['minion']['art'],
             'Visible encounter art differs from stage cast in '+stage_id)
        need(st['bossId'] in manifest['bosses'] and st['leadEnemyId'] in manifest['enemies'] and
             any(e['kind']=='boss' and e['actor']==st['bossId'] for e in st['events']) and
             any(e['kind']=='formation' and e['actor']==st['leadEnemyId'] for e in st['events']),
             'Unique principal actors must actually appear in '+st['id'])
    for pat in ('assets/overhead11/S{:02}.jpg','assets/campaign10/stage-{:02}.jpg','assets/campaign10/floor-{:02}.jpg','assets/campaign10/edge-{:02}.png','assets/story10/bridge-{:02}.jpg','assets/quest10/S{:02}.png'):
        group = [pat.format(i) for i in range(1,49)]
        need(all((game/item).is_file() for item in group),'Missing stage-linked painting for '+pat)
        need(len({hashlib.sha256((game/item).read_bytes()).digest() for item in group})==48,
             'Repeated stage-linked image for '+pat)
        if pat.startswith('assets/overhead11/'):
            for item in group:
                with (game/item).open('rb') as painting:
                    valid_header = painting.read(3) == b'\xff\xd8\xff'
                    painting.seek(-2,2)
                    need(valid_header and painting.read()==b'\xff\xd9', 'Unreadable full-field route painting: '+item)
        paths.update(group)
    for name in ('title.jpg','prologue-1.jpg','prologue-2.jpg','prologue-3.jpg','epilogue.jpg','bamboo.wav','paper.wav'):
        url='assets/story10/'+name
        need((game/url).is_file(),'Missing opening or epilogue asset '+url)
        paths.add(url)
    endings = ('assets/story10/ending-fare-returned.jpg','assets/story10/ending-broken-crown.jpg')
    replay = (game/'journey-record.js').read_text()
    need(all(file in replay and jpeg_size(game/file)==(1536,1024) for file in endings),
         'Both gallery endings must use their authored 1536×1024 artwork')
    need((game/endings[0]).read_bytes() != (game/endings[1]).read_bytes(),'The two endings share one illustration')
    paths.update(endings)
    poses = data['heroAnchors'][data['heroAnchors']['active_poses']]
    need({pose['id'] for pose in poses} == {'left','neutral','right'}, 'Three registered flight poses are required')
    for pose in poses:
        name = pose['id']
        size = pose['size_px']
        image = (game / manifest['hero'][name]).read_bytes()
        need(list(struct.unpack_from('>II', image, 16)) == size, 'Unexpected rider texture size: ' + name)
        px = pose['waist_px_top_left']
        anchor = manifest['heroAnchors'][name]
        need(all(abs(fraction * extent - pixel) < .01 for fraction, extent, pixel in zip(anchor, size, px)),
             'Flight renderer and waist registration disagree: ' + name)
    for boss, rig in data['rigs'].items():
        image = (game / manifest['bosses'][boss]).read_bytes()
        need(hashlib.sha256(image).hexdigest() == rig['sourceSha256'], 'Guardian registration is stale: ' + boss)
        for part, geometry in rig['parts'].items():
            layer = (game / manifest['bossParts'][boss][part]).read_bytes()
            need(list(struct.unpack_from('>II', layer, 16)) == geometry['sizePx'],
                 'Guardian layer dimensions disagree with registration: ' + boss + '/' + part)
    need(set(route_atlas) == set(wanted) and all((game/route['art']).is_file() for route in route_atlas.values()),
         'Active stage illustrations are incomplete')
    paths.add('assets/brand/title-landscape.jpg')
    emblems = {'assets/route17/'+name+'.png' for name in ('relay','shelter','cut','escort','cross','fork','ward','charge')}
    need(all(motion_size(game/file)==(96,96) for file in emblems),'Missing RGBA route emblem at flight resolution')
    need(len({hashlib.sha256((game/file).read_bytes()).digest() for file in emblems}) == len(emblems), 'Duplicate route emblems')
    paths.update(emblems)
    validate_motion(game, ordinary_ids, paths)
    verify_battle_score(game, manifest, paths)
    pngs, animations = validate_game_art(game, paths)
    print(f'Checked {pngs} PNG image headers and checksums, including {animations} animated gallery objects.')
    print('Validated 3 Xcode targets, 1 scheme, 48 stages, 48 distinct overhead route paintings, 48 animated guardians, 48 animated lead spirits, 24 animated supporting spirits, 40 items, 7 cast and '+str(len(paths))+' linked offline assets.')


if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--project-root',type=Path,default=PROJECT)
    try:
        validate(args.parse_args().project_root.resolve())
    except (OSError,ValueError,KeyError,IndexError,ET.ParseError) as error:
        sys.exit('Project check failed: '+str(error))
