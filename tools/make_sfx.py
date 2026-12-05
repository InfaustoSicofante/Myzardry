import subprocess, sys, os
P='/mnt/project-files/'; U='/mnt/user-data/uploads/'
OUT=sys.argv[1]; os.makedirs(OUT, exist_ok=True)
TRIM='silenceremove=start_periods=1:start_threshold=-55dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB,areverse'
# id: (file, start, maxdur, extra filters)
ONE={
 'step1':(U+'23dd5a42-freesound_community-stone-steps-6748.mp3',0.10,0.5,''),
 'step2':(U+'23dd5a42-freesound_community-stone-steps-6748.mp3',0.63,0.5,''),
 'step3':(U+'23dd5a42-freesound_community-stone-steps-6748.mp3',1.19,0.5,''),
 'step4':(U+'23dd5a42-freesound_community-stone-steps-6748.mp3',1.77,0.5,''),
 'stairs':(U+'23dd5a42-freesound_community-stone-steps-6748.mp3',2.30,2.6,''),
 'bump':(P+'u_xjrmmgxfru-hit-rock-02-266304.mp3',0,0.7,''),
 'door':(U+'0f548f7a-dragon-studio-opening-door-450444.mp3',0,1.7,''),
 'chest':(U+'2685ca15-edr-fence-lock-rattle-158049.mp3',0,1.1,''),
 'gold':(U+'058c2902-freesound_gamestudio-drop-coin-384921.mp3',0,1.2,''),
 'coin':(U+'881a31fd-freesound_community-coin-flip-88793.mp3',0,1.6,''),
 'trap':(P+'freesound_community-stoneblockdragwoodgrind-82327.mp3',0,1.2,''),
 'boulder':(U+'c7aa567e-dragon-studio-boulder-impact-487673.mp3',0,2.2,''),
 'descend':(U+'013add50-soundreality-match-cave-164967.mp3',0,4.0,''),
 'encounter':(P+'creatorshome-draw-a-sword-327726.mp3',0,2.0,''),
 'roar':(U+'cd317412-the-vampires-monster-weretiger-yarik-roar-6-321637.mp3',0,1.1,''),
 'swing1':(U+'79cf2dc1-jofae-swing-whoosh-1104101.mp3',0,0.4,''),
 'swing2':(P+'49053354-sword-slash-315218.mp3',0,0.65,''),
 'swing3':(P+'chromascension-slash-542396.mp3',0,0.9,''),
 'hit1':(U+'277d5ac8-freesound_community-weapon-blow-104421.mp3',0,1.0,''),
 'hit2':(U+'028d64ba-universfield-punch-04-383965.mp3',0,0.9,''),
 'hit3':(U+'ce2e04cb-u_xjrmmgxfru-flesh-impact-266316.mp3',0,0.65,''),
 'hit4':(U+'0ffdfa8c-u_xjrmmgxfru-hit-flesh-02-266309.mp3',0,0.65,''),
 'hit5':(U+'794785c5-ragecore29-htf-flesh-impact-1-480118.mp3',0,1.0,''),
 'crit1':(U+'a4f4b7f1-universfield-sword-blade-slicing-flesh-352708.mp3',0,1.3,''),
 'crit2':(U+'40ace8f6-freesound_community-strong-blow-98195.mp3',0,1.4,''),
 'miss1':(P+'voicebosch-sword-block-the-ballad-of-blades-257226.mp3',0,0.95,''),
 'miss2':(P+'voicebosch-sword-deflection-the-ballad-of-the-blades-255962.mp3',0,0.9,''),
 'miss3':(P+'metalcrow-metal-blade-on-stone-scratch-113504.mp3',0,1.0,''),
 'phit1':(U+'745b7e8b-dragon-studio-armor-impact-from-sword-393843.mp3',0,1.2,''),
 'phit2':(P+'yodguard-shield_impact-3-382411.mp3',0,0.6,''),
 'mdie':(U+'a7ce0c4a-dragon-studio-bone-breaking-effect-393836.mp3',0,1.7,''),
 'ko':(P+'dragon-studio-female-sigh-450446.mp3',0,2.1,''),
 'asleep':(P+'soundreality-exhale-317875.mp3',0,2.5,''),
 'fire':(U+'899db375-yodguard-dark-magic-1-378650.mp3',0,2.5,''),
 'sleep':(U+'707b940b-yodguard-dark-magic-5-378651.mp3',0,2.5,''),
 'lightning':(U+'4cf56a6c-yodguard-dark-magic-6-378652.mp3',0,2.5,''),
 'heal':(P+'yodguard-healing-magic-2-378663.mp3',0,2.5,''),
 'whisper1':(U+'3028958a-dragon-studio-ghost-whisper-351569.mp3',0,5.0,''),
 'whisper2':(U+'4bc9cbcc-dragon-studio-creepy-ghost-whisper-410564.mp3',0,2.5,''),
 'whisper3':(U+'9b40a9e6-dragon-studio-creepy-whisper-472369.mp3',0,3.2,''),
 'victory':(P+'freesound_community-medieval-fanfare-6826.mp3',0,5.3,''),
 'levelup':(U+'835169a2-alexis_gaming_cam-riser-paper-415195.mp3',0,3.5,''),
 'map':(U+'19306c86-freesound_community-paper-rustle-81855.mp3',0,1.2,''),
 'menu':(U+'efa2c7d9-makigai_maimai-paper-245786.mp3',0,0.8,''),
}
LOOP={ # id: (file, start, len, loudness)
 'amb_dungeon':(P+'joelfazhari-old-mine-ambience-200677.mp3',40,60,-26),
 'amb_boss':(P+'coghezzi-ncient-temple-horror-ambience-dark-catacombs-atmosphere-539976.mp3',2,46,-24),
 'amb_town':(P+'soundreality-fire-crackling-sound-499636.mp3',5,40,-26),
 'heartbeat':(U+'e1d90333-tomas_herudek-heartbeat-slow-and-simple-529663.mp3',2,12,-20),
}
def run(args):
    r=subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y']+args)
    if r.returncode: sys.exit('fail '+str(args))
for k,(f,s,d,x) in ONE.items():
    fade=max(0.03,min(0.25,d*0.15))
    af=f"{TRIM},atrim=0:{d},afade=t=out:st={d-fade}:d={fade},loudnorm=I=-16:TP=-1.5"+(','+x if x else '')
    run(['-ss',str(s),'-i',f,'-ac','1','-ar','44100','-af',af,'-c:a','libvorbis','-q:a','3',f'{OUT}/{k}.ogg'])
for k,(f,s,d,lu) in LOOP.items():
    X=2; w='/tmp/_seg.wav'
    run(['-ss',str(s),'-t',str(d+X),'-i',f,'-ac','1','-ar','44100',w])
    fc=(f"[0:a]atrim={X}:{d+X},asetpts=N/SR/TB[body];[1:a]atrim=0:{X},asetpts=N/SR/TB[h];"
        f"[body][h]acrossfade=d={X}:c1=tri:c2=tri,loudnorm=I={lu}:TP=-2,aresample=44100[o]")
    run(['-i',w,'-i',w,'-filter_complex',fc,'-map','[o]','-c:a','libvorbis','-q:a','1',f'{OUT}/{k}.ogg'])
print('ok')
