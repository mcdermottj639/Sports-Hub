// Thanksgiving 2026 · historical replay, isolated from the live scoreboard and model.
// ESPN event 401873080, https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=401873080
// 195 drive events (including clock stoppages) joined to ESPN winprobability by playId.
// Scores follow scoringPlays, with conversions included on the touchdown. The Q4 10:11
// conversion flag therefore does not rewind the combined 38-point Dallas score.
// Field coordinates are normalized from ESPN yardLine to yards from the PHI goal.
// WP is Philadelphia's percentage, stored in hundredths (10000 = 100%). No ties in this feed.
// The captions are short factual summaries. The field is schematic, not player tracking.
(function (root) {
  'use strict';

  const events = [
    // Q, clock, PHI, DAL, WP, possession, start, end, down, distance, drive, made FG, caption
    [1,"15:00",0,0,1681,"PHI",35,77,0,0,1,0,"Kickoff · return"],
    [1,"14:56",0,0,1566,"DAL",77,60,1,10,1,0,"PHI · defensive pass interference · 17 yd"],
    [1,"14:51",0,0,1610,"DAL",60,57,1,10,1,0,"Williams · rush · +3 yd"],
    [1,"14:18",0,0,1589,"DAL",57,53,2,7,1,0,"Williams · rush · +4 yd"],
    [1,"13:41",0,0,1495,"DAL",53,48,3,3,1,0,"Prescott to Williams · +5 yd"],
    [1,"13:25",0,0,1500,"DAL",48,48,1,10,1,0,"Official Timeout"],
    [1,"13:16",0,0,1361,"DAL",48,39,1,10,1,0,"Williams · rush · +9 yd"],
    [1,"12:43",0,0,1328,"DAL",39,27,2,1,1,0,"Williams · rush · +12 yd"],
    [1,"12:06",0,0,1450,"DAL",27,27,1,10,1,0,"Prescott · incomplete"],
    [1,"12:00",0,0,1467,"DAL",27,25,2,10,1,0,"Corbin · rush · +2 yd"],
    [1,"11:22",0,0,1697,"DAL",25,35,3,8,1,0,"DAL · offensive holding · 10 yd"],
    [1,"10:56",0,0,1207,"DAL",35,7,3,18,1,0,"Prescott to Lamb · +28 yd"],
    [1,"10:12",0,0,1187,"DAL",7,3,1,7,1,0,"Williams · rush · +4 yd"],
    [1,"9:37",0,0,1210,"DAL",3,1,2,3,1,0,"Williams · rush · +2 yd"],
    [1,"8:50",0,7,1058,"DAL",1,0,3,1,1,0,"Javonte Williams rushes for a one-yard TD."],
    [1,"8:50",0,7,1049,"DAL",65,65,-1,0,1,0,"Official Timeout"],
    [1,"8:50",0,7,963,"DAL",65,6,0,0,2,0,"Kickoff · return"],
    [1,"8:45",0,7,920,"PHI",6,8,1,10,2,0,"Barkley · rush · +2 yd"],
    [1,"8:05",0,7,1027,"PHI",8,17,2,8,2,0,"Milton to Goedert · +9 yd"],
    [1,"7:52",0,7,1029,"PHI",17,17,1,10,2,0,"Official Timeout"],
    [1,"7:42",0,7,988,"PHI",17,19,1,10,2,0,"Barkley · rush · +2 yd"],
    [1,"7:02",0,7,949,"PHI",19,19,2,8,2,0,"Milton · incomplete"],
    [1,"6:58",0,7,1136,"PHI",19,35,3,8,2,0,"Milton to Smith · +16 yd"],
    [1,"6:38",0,7,1139,"PHI",35,35,1,10,2,0,"Official Timeout"],
    [1,"6:27",0,7,995,"PHI",35,30,1,10,2,0,"Milton to Lemon · -5 yd"],
    [1,"5:46",0,7,1278,"PHI",30,55,2,15,2,0,"Milton to Moore · +25 yd"],
    [1,"5:16",0,7,1264,"PHI",55,59,1,10,2,0,"Barkley · rush · +4 yd"],
    [1,"4:38",0,7,1190,"PHI",59,59,2,6,2,0,"Barkley · rush · +0 yd"],
    [1,"4:02",0,7,1103,"PHI",59,64,3,6,2,0,"Milton to Smith · +5 yd"],
    [1,"3:19",0,7,911,"PHI",64,63,4,1,2,0,"Barkley · rush · -1 yd"],
    [1,"3:14",0,7,911,"DAL",63,63,1,10,2,0,"Official Timeout"],
    [1,"3:14",0,7,987,"DAL",63,63,1,10,3,0,"Prescott · incomplete"],
    [1,"3:07",0,7,979,"DAL",63,59,2,10,3,0,"Williams · rush · +4 yd"],
    [1,"2:25",0,7,1107,"DAL",59,69,3,6,3,0,"DAL · offensive holding · 10 yd"],
    [1,"1:56",0,7,771,"DAL",69,33,3,16,3,0,"Prescott to Pickens · +36 yd"],
    [1,"1:14",0,7,810,"DAL",33,31,1,10,3,0,"Williams · rush · +2 yd"],
    [1,"0:36",0,14,515,"DAL",31,0,2,8,3,0,"Prescott finds Turpin for a 31-yard TD."],
    [1,"0:36",0,14,510,"DAL",65,65,-1,0,3,0,"Official Timeout"],
    [1,"0:36",0,14,486,"DAL",65,15,0,0,4,0,"Kickoff · flag"],
    [1,"0:30",0,14,503,"PHI",15,20,1,10,4,0,"DAL · illegal contact · 5 yd"],
    [1,"0:00",0,14,503,"PHI",20,20,1,10,4,0,"End of quarter"],
    [2,"15:00",0,14,475,"PHI",20,21,1,10,4,0,"Milton to Lemon · +1 yd"],
    [2,"14:21",0,14,484,"PHI",21,25,2,9,4,0,"Shipley · rush · +4 yd"],
    [2,"13:46",0,14,422,"PHI",25,25,3,5,4,0,"Milton sacked · +0 yd"],
    [2,"13:10",0,14,422,"PHI",25,65,4,5,4,0,"Punt · 64 yd"],
    [2,"12:58",0,14,421,"DAL",65,65,1,10,4,0,"Official Timeout"],
    [2,"12:58",0,14,418,"DAL",65,60,1,10,5,0,"Corbin · rush · +5 yd"],
    [2,"12:29",0,14,445,"DAL",60,60,2,5,5,0,"Prescott · incomplete"],
    [2,"12:23",0,14,511,"DAL",60,60,3,5,5,0,"Prescott · incomplete"],
    [2,"12:20",0,14,493,"DAL",60,18,4,5,5,0,"Punt · 54 yd"],
    [2,"12:11",0,14,516,"PHI",18,24,1,10,6,0,"Shipley · rush · +6 yd"],
    [2,"11:35",0,14,603,"PHI",24,48,2,4,6,0,"Milton to Smith · +24 yd"],
    [2,"11:04",0,14,600,"PHI",48,52,1,10,6,0,"Shipley · rush · +4 yd"],
    [2,"10:27",0,14,502,"PHI",52,46,2,6,6,0,"Milton sacked · -6 yd"],
    [2,"9:44",0,14,688,"PHI",46,66,3,12,6,0,"Milton to Lemon · +20 yd"],
    [2,"9:02",0,14,703,"PHI",66,70,1,10,6,0,"Shipley · rush · +4 yd"],
    [2,"8:24",0,14,663,"PHI",70,70,2,6,6,0,"Milton · incomplete"],
    [2,"8:18",0,14,576,"PHI",70,70,3,6,6,0,"Milton · incomplete"],
    [2,"8:09",3,14,667,"PHI",70,100,4,6,6,1,"Elliott makes a 48-yard field goal."],
    [2,"8:09",3,14,667,"PHI",35,35,-1,0,6,0,"Official Timeout"],
    [2,"8:09",3,14,602,"PHI",35,60,0,0,7,0,"Kickoff · flag"],
    [2,"8:09",3,14,608,"DAL",60,56,1,10,7,0,"Williams · rush · +4 yd"],
    [2,"7:27",3,14,548,"DAL",56,46,2,6,7,0,"Turpin · rush · +10 yd"],
    [2,"6:49",3,14,541,"DAL",46,41,1,10,7,0,"Prescott · rush · +5 yd"],
    [2,"6:02",3,14,547,"DAL",41,41,2,5,7,0,"DAL timeout"],
    [2,"6:02",3,14,487,"DAL",41,31,2,5,7,0,"Prescott to Lamb · +10 yd"],
    [2,"5:27",3,14,389,"DAL",31,12,1,10,7,0,"Prescott to Lamb · +19 yd"],
    [2,"5:09",3,21,285,"DAL",12,0,1,10,7,0,"Williams scores on a 12-yard run."],
    [2,"5:09",3,21,281,"DAL",65,65,-1,0,7,0,"Official Timeout"],
    [2,"5:09",3,21,300,"DAL",65,30,0,0,8,0,"Kickoff · return"],
    [2,"5:02",3,21,337,"PHI",30,44,1,10,8,0,"DAL · defensive pass interference · 14 yd"],
    [2,"4:56",3,21,356,"PHI",44,50,1,10,8,0,"Shipley · rush · +6 yd"],
    [2,"4:06",10,21,671,"PHI",50,100,2,4,8,0,"Milton connects with Smith for a 50-yard TD."],
    [2,"4:06",10,21,651,"PHI",35,71,0,0,9,0,"Kickoff · return"],
    [2,"4:01",10,21,660,"DAL",71,67,1,10,9,0,"Williams · rush · +4 yd"],
    [2,"3:22",10,21,616,"DAL",67,62,2,6,9,0,"Prescott to Williams · +5 yd"],
    [2,"2:40",10,21,605,"DAL",62,60,3,1,9,0,"Williams · rush · +2 yd"],
    [2,"2:00",10,21,603,"DAL",60,60,1,10,9,0,"Two-minute warning"],
    [2,"2:00",10,21,582,"DAL",60,55,1,10,9,0,"PHI · illegal contact · 5 yd"],
    [2,"1:52",10,21,522,"DAL",55,42,1,10,9,0,"Prescott to Pickens · +13 yd"],
    [2,"1:18",10,21,564,"DAL",42,40,1,10,9,0,"Williams · rush · +2 yd"],
    [2,"1:12",10,21,573,"DAL",40,40,2,8,9,0,"DAL timeout"],
    [2,"1:12",10,21,472,"DAL",40,30,2,8,9,0,"PHI · defensive pass interference · 10 yd"],
    [2,"1:07",10,21,342,"DAL",30,1,1,10,9,0,"PHI · defensive pass interference · 29 yd"],
    [2,"1:01",10,21,361,"DAL",1,2,1,1,9,0,"Williams · rush · -1 yd"],
    [2,"0:20",10,21,394,"DAL",2,2,2,2,9,0,"PHI timeout"],
    [2,"0:20",10,21,406,"DAL",2,2,2,2,9,0,"Prescott · incomplete"],
    [2,"0:16",10,21,449,"DAL",2,12,3,2,9,0,"DAL · offensive pass interference · 10 yd"],
    [2,"0:12",10,21,443,"DAL",12,12,3,12,9,0,"PHI timeout"],
    [2,"0:04",10,28,231,"DAL",12,0,3,12,9,0,"Williams catches a 12-yard TD from Prescott."],
    [2,"0:04",10,28,230,"DAL",65,35,0,0,10,0,"Kickoff · touchback"],
    [2,"0:04",10,28,230,"PHI",35,34,1,10,10,0,"Milton · kneel · -1 yd"],
    [2,"0:00",10,28,216,"PHI",34,34,0,0,10,0,"Halftime"],
    [3,"15:00",10,28,264,"DAL",65,27,0,0,11,0,"Kickoff · return"],
    [3,"14:52",10,28,244,"PHI",27,32,1,10,11,0,"Milton to Smith · +5 yd"],
    [3,"14:14",10,28,196,"PHI",32,23,2,5,11,0,"Milton sacked · -9 yd"],
    [3,"13:33",10,28,181,"PHI",23,23,3,14,11,0,"Milton · incomplete"],
    [3,"13:25",10,28,197,"PHI",23,79,4,14,11,0,"Punt · 56 yd"],
    [3,"13:17",10,28,198,"DAL",80,80,1,10,11,0,"Official Timeout"],
    [3,"13:17",10,28,215,"DAL",79,77,1,10,12,0,"Williams · rush · +2 yd"],
    [3,"12:38",10,28,162,"DAL",77,55,2,8,12,0,"Prescott to Lamb · +22 yd"],
    [3,"11:54",10,28,198,"DAL",55,60,1,10,12,0,"Williams · rush · -5 yd"],
    [3,"11:15",10,28,175,"DAL",60,52,2,15,12,0,"Corbin · rush · +8 yd"],
    [3,"10:39",10,28,222,"DAL",52,63,3,7,12,0,"Prescott sacked · -11 yd"],
    [3,"9:54",10,28,203,"DAL",63,21,4,18,12,0,"Punt · 44 yd"],
    [3,"9:44",10,28,202,"PHI",21,21,1,10,12,0,"Official Timeout"],
    [3,"9:44",10,28,211,"PHI",21,25,1,10,13,0,"Shipley · rush · +4 yd"],
    [3,"9:08",10,28,229,"PHI",25,31,2,6,13,0,"Shipley · rush · +6 yd"],
    [3,"8:28",10,28,149,"PHI",31,21,1,10,13,0,"Milton sacked · -10 yd"],
    [3,"7:48",10,28,145,"PHI",21,24,2,20,13,0,"Shipley · rush · +3 yd"],
    [3,"7:08",10,28,129,"PHI",24,24,3,17,13,0,"Milton · incomplete"],
    [3,"6:59",10,28,122,"PHI",24,59,4,17,13,0,"Punt · 68 yd"],
    [3,"6:46",10,28,120,"DAL",59,59,1,10,13,0,"Official Timeout"],
    [3,"6:46",10,28,146,"DAL",59,59,1,10,14,0,"Prescott · incomplete"],
    [3,"6:38",10,28,98,"DAL",59,40,2,10,14,0,"Prescott to Brown · +19 yd"],
    [3,"5:56",10,28,137,"DAL",40,50,1,10,14,0,"DAL · offensive pass interference · 10 yd"],
    [3,"5:50",10,28,132,"DAL",50,44,1,20,14,0,"Williams · rush · +6 yd"],
    [3,"5:14",10,28,127,"DAL",44,40,2,14,14,0,"Prescott to Lamb · +4 yd"],
    [3,"4:32",10,28,145,"DAL",40,41,3,10,14,0,"Prescott to Pickens · -1 yd"],
    [3,"3:35",10,31,64,"DAL",41,0,4,11,14,1,"Aubrey hits from 59 yards. Dallas leads by 21."],
    [3,"3:35",10,31,64,"DAL",65,65,-1,0,14,0,"Official Timeout"],
    [3,"3:35",10,31,63,"DAL",65,20,0,0,15,0,"Kickoff · return"],
    [3,"3:30",10,31,70,"PHI",20,25,1,10,15,0,"Shipley · rush · +5 yd"],
    [3,"2:50",10,31,81,"PHI",25,39,2,5,15,0,"Milton to Smith · +14 yd"],
    [3,"2:24",10,31,80,"PHI",39,43,1,10,15,0,"Shipley · rush · +4 yd"],
    [3,"1:45",10,31,68,"PHI",43,44,2,6,15,0,"Milton · rush · +1 yd"],
    [3,"1:00",10,31,86,"PHI",44,55,3,5,15,0,"Milton to Lemon · +11 yd"],
    [3,"0:15",17,31,237,"PHI",55,100,1,10,15,0,"Milton and Smith connect for a 45-yard TD."],
    [3,"0:15",17,31,229,"PHI",35,74,0,0,16,0,"Kickoff · return"],
    [3,"0:10",17,31,226,"DAL",74,69,1,10,16,0,"Williams · rush · +5 yd"],
    [3,"0:00",17,31,189,"DAL",65,65,2,1,16,0,"End of quarter"],
    [4,"15:00",17,31,209,"DAL",69,65,2,5,16,0,"Corbin · rush · +4 yd"],
    [4,"14:54",17,31,207,"DAL",65,65,3,1,16,0,"Official Timeout"],
    [4,"14:39",17,31,289,"DAL",65,65,3,1,16,0,"Williams · rush · +0 yd"],
    [4,"13:53",17,31,291,"DAL",65,70,4,1,16,0,"DAL · delay of game · 5 yd"],
    [4,"13:46",24,31,959,"DAL",70,100,4,6,16,0,"Kenny Moore II scores on a blocked punt."],
    [4,"13:46",24,31,840,"PHI",35,65,0,0,17,0,"Kickoff · touchback"],
    [4,"13:46",24,31,1141,"DAL",65,71,1,10,17,0,"Prescott sacked · -6 yd"],
    [4,"13:04",24,31,607,"DAL",71,32,2,16,17,0,"Prescott to Lamb · +39 yd"],
    [4,"12:24",24,31,635,"DAL",32,30,1,10,17,0,"Williams · rush · +2 yd"],
    [4,"11:46",24,31,678,"DAL",30,30,2,8,17,0,"Prescott · incomplete"],
    [4,"11:43",24,31,440,"DAL",30,18,3,8,17,0,"Prescott to Lamb · +12 yd"],
    [4,"10:57",24,31,435,"DAL",18,14,1,10,17,0,"Williams · rush · +4 yd"],
    [4,"10:11",24,38,200,"DAL",14,0,2,6,17,0,"Prescott scores on a 14-yard scramble."],
    [4,"10:11",24,38,200,"DAL",15,null,0,0,17,0,"DAL · false start · 5 yd"],
    [4,"10:11",24,38,138,"DAL",20,20,1,10,17,0,"Official Timeout"],
    [4,"10:11",24,38,326,"DAL",65,58,0,0,18,0,"Kickoff · return"],
    [4,"9:59",24,38,326,"PHI",58,62,1,10,18,0,"Milton to Smith · +4 yd"],
    [4,"9:35",24,38,516,"PHI",62,85,2,6,18,0,"Milton to Smith · +23 yd"],
    [4,"9:09",30,38,809,"PHI",85,100,1,10,18,0,"Milton runs 15 yards for six. Two-point try fails."],
    [4,"9:09",30,38,699,"PHI",35,80,0,0,19,0,"Kickoff · touchback"],
    [4,"9:09",30,38,679,"DAL",80,74,1,10,19,0,"Williams · rush · +6 yd"],
    [4,"8:32",30,38,964,"DAL",74,84,2,4,19,0,"DAL · offensive holding · 10 yd"],
    [4,"8:12",30,38,1041,"DAL",84,84,2,14,19,0,"Prescott · incomplete"],
    [4,"8:06",30,38,1157,"DAL",84,85,3,14,19,0,"Pickens catch followed by an illegal forward pass."],
    [4,"7:48",30,38,1228,"DAL",85,51,4,15,19,0,"Punt · 57 yd"],
    [4,"7:37",30,38,999,"PHI",51,51,1,10,20,0,"Milton · incomplete"],
    [4,"7:30",30,38,730,"PHI",51,46,2,10,20,0,"Milton sacked · -5 yd"],
    [4,"7:14",30,38,763,"PHI",46,46,3,15,20,0,"DAL timeout"],
    [4,"7:14",30,38,390,"PHI",46,48,3,15,20,0,"Durant intercepts Milton and returns it 14 yards."],
    [4,"7:05",30,38,389,"DAL",48,42,1,10,21,0,"Williams · rush · +6 yd"],
    [4,"6:23",30,38,235,"DAL",42,27,2,4,21,0,"Prescott to Pickens · +15 yd"],
    [4,"5:38",30,38,281,"DAL",27,27,1,10,21,0,"Williams · rush · +0 yd"],
    [4,"4:55",30,38,246,"DAL",27,25,2,10,21,0,"Corbin · rush · +2 yd"],
    [4,"4:14",30,38,230,"DAL",25,22,3,8,21,0,"Prescott to Luepke · +3 yd"],
    [4,"3:27",30,38,567,"DAL",22,22,4,5,21,0,"Aubrey misses wide left from 40 yards."],
    [4,"3:23",30,38,818,"PHI",30,44,1,10,22,0,"Milton to Cooper · +14 yd"],
    [4,"3:18",30,38,1156,"PHI",44,67,1,10,22,0,"Milton to Moore · +23 yd"],
    [4,"2:49",30,38,1741,"PHI",67,76,1,10,22,0,"Milton to Moore · +9 yd"],
    [4,"2:10",36,38,2663,"PHI",76,100,2,1,22,0,"Milton to Lemon for a 24-yard TD. Conversion fails."],
    [4,"2:10",36,38,2663,"PHI",98,null,0,0,22,0,"Holding wipes out the first conversion attempt."],
    [4,"2:10",36,38,1607,"PHI",35,65,0,0,23,0,"Kickoff · touchback"],
    [4,"2:10",36,38,2196,"DAL",65,63,1,10,23,0,"Williams · rush · +2 yd"],
    [4,"2:00",36,38,2131,"DAL",63,63,2,8,23,0,"Two-minute warning"],
    [4,"2:00",36,38,1142,"DAL",63,48,2,8,23,0,"Prescott to Spann-Ford · +15 yd"],
    [4,"1:54",36,38,684,"DAL",48,48,1,10,23,0,"PHI timeout"],
    [4,"1:54",36,38,1078,"DAL",48,44,1,10,23,0,"Williams · rush · +4 yd"],
    [4,"1:49",36,38,612,"DAL",44,44,2,6,23,0,"PHI timeout"],
    [4,"1:49",36,38,717,"DAL",44,41,2,6,23,0,"Williams · rush · +3 yd"],
    [4,"1:44",36,38,233,"DAL",41,41,3,3,23,0,"PHI timeout"],
    [4,"1:44",36,38,1382,"DAL",41,39,3,3,23,0,"Williams · rush · +2 yd"],
    [4,"0:55",36,38,984,"DAL",39,39,4,1,23,0,"DAL timeout"],
    [4,"0:55",36,38,4046,"DAL",39,48,4,1,23,0,"Robinson sacks Prescott on fourth down. Eagles ball."],
    [4,"0:50",36,38,3044,"PHI",48,48,1,10,24,0,"Milton · incomplete"],
    [4,"0:43",36,38,3135,"PHI",48,48,2,10,24,0,"DAL timeout"],
    [4,"0:43",36,38,5594,"PHI",48,57,2,10,24,0,"Milton to Smith · +9 yd"],
    [4,"0:23",36,38,4681,"PHI",57,59,3,1,24,0,"DAL · defensive pass interference · 2 yd"],
    [4,"0:19",36,38,3541,"PHI",59,59,1,10,24,0,"Milton · incomplete"],
    [4,"0:15",36,38,4893,"PHI",59,64,2,10,24,0,"Milton to Smith · +5 yd"],
    [4,"0:11",36,38,2869,"PHI",64,59,3,5,24,0,"PHI · false start · 5 yd"],
    [4,"0:11",36,38,1913,"PHI",59,59,3,10,24,0,"Milton · incomplete"],
    [4,"0:02",39,38,9914,"PHI",59,100,4,10,24,1,"Elliott puts Philadelphia ahead from 59 yards."],
    [4,"0:02",39,38,9828,"PHI",35,65,0,0,25,0,"Kickoff · touchback"],
    [4,"0:02",39,38,9990,"DAL",65,28,1,10,25,0,"Mukuba intercepts Prescott at the Philadelphia 28."],
    [4,"0:00",39,38,10000,"PHI",28,28,0,0,25,0,"Final. Philadelphia wins by one."]
  ].map(([q, clock, away, home, odds, team, from, to, down, distance, drive, fg, text]) =>
    ({q, clock, away, home, wp: odds / 100, team, from, to, down, distance, drive, fg, text}));

  // Official ESPN team marks via a.espncdn.com/combiner/i?img=/i/teamlogos/nfl/500/{team}.png&w=96&h=96
  const marks = {
    phi: 'data:image/png;base64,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',
    dal: 'data:image/png;base64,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'
  };

  const css = `
    :host{display:block;min-width:0;width:100%;max-width:100%;box-sizing:border-box}
    :host{--r-ink:#152931;--r-muted:#4e636c;--r-accent:#006754;--r-line:#d7e1e3;--r-paper:#fff;--r-play:white}
    :host([data-theme=dark]){--r-ink:#f6f9fc;--r-muted:#b9c6d1;--r-accent:#52e3bc;--r-line:#344851;--r-paper:#111e27;--r-play:#09201f}
    @media(prefers-color-scheme:dark){
      :host(:not([data-theme=light])){--r-ink:#f6f9fc;--r-muted:#b9c6d1;--r-accent:#52e3bc;--r-line:#344851;--r-paper:#111e27;--r-play:#09201f}
    }
    .rpl{container-type:inline-size;overflow:hidden;border:1px solid var(--hub-line, var(--r-line));border-radius:16px;color:var(--hub-ink, var(--r-ink));background:var(--hub-paper, var(--r-paper));font:500 14px/1.25 'Inter',Archivo,system-ui,sans-serif;font-variant-numeric:tabular-nums;box-shadow:0 5px 18px #0017370a;text-align:left}
    .rpl *{box-sizing:border-box}
    .rpl .rplMeta,.rplBoard,.rplTeam,.rplStats,.rplControls,.rplJumps{display:flex;align-items:center}
    .rpl .rplMeta,.rplNote{font:500 12px/1.3 Inter,Archivo,system-ui,sans-serif;color:var(--hub-muted, var(--r-muted))}
    .rpl .rplMeta{gap:10px;padding:12px 14px 0;flex-wrap:wrap}
    .rplMeta span:first-child{text-transform:uppercase;font-weight:800;letter-spacing:.06em;color:var(--hub-accent, var(--r-accent));display:flex;align-items:center;gap:6px}
    .rplMeta span:first-child::before{content:'';width:14px;height:10px;background:currentColor;clip-path:polygon(0 50%,50% 0,50% 50%,100% 0,100% 100%,50% 50%,50% 100%)}
    .rplN{margin-left:auto}
    .rplBoard{padding:8px 10px;justify-content:space-between;gap:5px;line-height:1;font-family:'Barlow Condensed','Arial Narrow',sans-serif;font-weight:700}
    .rplTeam{flex:1;gap:clamp(3px,1.7cqw,12px);font-size:clamp(20px,6cqw,34px)}
    .rplTeam:last-child{justify-content:end}
    .rplTeam img{width:clamp(34px,10cqw,64px);height:auto;aspect-ratio:1;object-fit:contain}
    .rpl .rplTeam b{font:700 clamp(32px,10cqw,58px)/1 'Barlow Condensed','Arial Narrow',sans-serif;letter-spacing:-.025em}
    .rplAway{margin-left:auto}
    .rplHome{margin-right:auto}
    .rplClk{margin-inline:1cqw;background:#101c31;color:#fff;font-size:clamp(16px,4cqw,21px);padding:7px 10px;border-radius:6px;white-space:nowrap;min-width:16%;text-align:center}
    .rplField{display:block;width:100%;height:auto}
    .rplCaption{min-height:calc(2.7em + 18px);font-size:clamp(14px,3.8cqw,17px);font-weight:700;padding:12px 14px 6px;line-height:1.35;letter-spacing:-.017em}
    .rplStats{margin:0 14px;color:var(--hub-muted, var(--r-muted));font-size:13px;font-weight:600;gap:6px;flex-wrap:wrap}
    .rpl .rplWP{color:var(--hub-ink, var(--r-ink));font:750 16px/1.25 Inter,Archivo,system-ui,sans-serif;margin-left:auto}
    .rplDelta{font-size:12px}
    .rplPlot{position:relative;height:clamp(50px,14cqw,70px);margin:6px 15px 7px}
    .rplPlot svg{display:block;width:100%;height:100%}
    .rplCursor{position:absolute;top:3%;height:94%;width:2px;background:var(--hub-ink, var(--r-ink));pointer-events:none;transform:translateX(-50%)}
    .rplPoint{position:absolute;left:50%;width:12px;height:12px;border-radius:50%;background:var(--hub-ink, var(--r-ink));border:2px solid var(--hub-paper, var(--r-paper));transform:translate(-50%,-50%)}
    .rplPlot .rplRange{position:absolute;inset:0 -8px;margin:0;width:calc(100% + 16px);height:100%;opacity:0;cursor:ew-resize;touch-action:pan-y}
    .rplPlot:focus-within{outline:2px solid var(--hub-accent, var(--r-accent));outline-offset:2px}
    .rplControls,.rplJumps{display:grid;grid-template-columns:44px 44px 44px 1fr 1fr;padding-inline:8px}
    .rplJumps{grid-template-columns:repeat(4,1fr) 1.4fr 1.2fr;margin-top:4px}
    .rpl button{border:0;border-radius:9px;background:transparent;color:var(--hub-ink, var(--r-ink));display:flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;width:auto;gap:0;padding:2px;cursor:pointer;font:700 13px/1.12 Inter,Archivo,system-ui,sans-serif;letter-spacing:-.02em}
    .rpl button:disabled{opacity:.45;cursor:default}
    .rpl button[aria-pressed=true],.rpl button:hover:not(:disabled){color:var(--hub-accent, var(--r-accent));background:color-mix(in srgb,var(--hub-accent, var(--r-accent)) 9%,transparent)}
    .rpl button:focus-visible{outline:2px solid var(--hub-accent, var(--r-accent));outline-offset:-2px}
    .rpl button.rplPlay,.rpl button.rplPlay:hover{background:var(--r-accent);color:var(--r-play);border-radius:100%}
    .rpl .rplControls button:nth-child(5){color:var(--hub-accent, var(--r-accent))}
    .rplNote{text-align:center;padding:2px 12px 4px}
    @container (max-width:325px){.rplBoard{padding-inline:6px}.rplTeam img{width:29px}.rplTeam{gap:3px}.rplClk{margin:0;padding:6px}.rpl .rplMeta{padding-inline:8px;gap:6px}.rplControls,.rplJumps{padding-inline:3px}.rplStats{margin-inline:8px;gap:4px}.rplStats,.rpl button{font-size:12px}.rpl .rplWP{font-size:14px}.rpl .rplTeam b{font-size:28px}}

    @container(min-width:495px){.rplCaption{min-height:calc(1.35em + 18px)}}
    .rpl button{appearance:none;-webkit-appearance:none;touch-action:manipulation}
    .rplTeam img{filter:drop-shadow(0 0 1px #fff)}
    .rplNote summary{padding:6px;cursor:pointer;min-height:44px;display:flex;align-items:center;justify-content:center;gap:5px}
    .rplNote summary::-webkit-details-marker{display:none}
    .rplNote summary::after{content:'+';font-weight:700;color:var(--hub-accent,var(--r-accent))}
    .rplNote[open] summary::after{content:'−'}
    .rplNote p{margin:0 0 8px;text-align:left;line-height:1.45}
    .rplNote summary:focus-visible{outline:2px solid var(--hub-accent,var(--r-accent))}
    .rplRange{appearance:none;-webkit-appearance:none}
    .rplRange::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:16px;height:44px}
    .rplRange::-moz-range-thumb{width:16px;height:44px}
    .rplDrive{display:flex;align-items:center;justify-content:space-between;margin:0 8px;color:var(--hub-muted,var(--r-muted));font-size:12px}
    .rplDrive button{color:var(--hub-accent,var(--r-accent));padding:0 8px;font-size:12px}
    @container(min-width:368px) and (max-width:495px){
      .rplTeam img{width:10cqw}
      .rplTeam{gap:4px;font-size:5cqw}
      .rpl .rplTeam b{font-size:9cqw}
      .rplClk{margin:0;padding-inline:6px}
    }
    @container(max-width:367px){
      .rplTeam img{width:clamp(24px,9cqw,34px)}
      .rplTeam{gap:3px;font-size:clamp(15px,5cqw,18px)}
      .rpl .rplTeam b{font-size:clamp(24px,8cqw,28px)}
      .rplClk{font-size:14px;padding:6px 4px;margin:0}
      .rplJumps{grid-template-columns:repeat(4,44px) minmax(48px,1fr) minmax(44px,1fr)}
      .rplBoard{padding-inline:6px;gap:4px}
      .rplStats{gap:4px;margin-inline:9px;font-size:12px}
      .rplStats .rplWP{font-size:14px}
      .rplDelta{font-size:11px}
      .rplMeta span:first-child{letter-spacing:.02em}
    }
    @container(max-width:280px){
      .rplTeam img{display:none}
      .rplJumps{grid-template-columns:repeat(3,1fr)}
      .rplControls{grid-template-columns:repeat(6,1fr);padding:0 4px}
      .rplControls button{grid-column:span 2}
      .rplControls button.rplPlay{width:44px;justify-self:center}
      .rplControls button:nth-child(n+4){grid-column:span 3}
      .rplDrive{margin-inline:3px;justify-content:center}
      .rplDrive button{padding-inline:2px}
      .rplMeta span:first-child::before{display:none}
    }
  `;

  const last = events.length - 1;
  const indexes = test => events.map((p, i) => test(p, i) ? i : -1).filter(i => i >= 0);
  const quarters = indexes((p, i) => !i || events[i - 1].q !== p.q);
  const drives = indexes((p, i) => !i || events[i - 1].drive !== p.drive);
  const scores = indexes((p, i) => i && (events[i - 1].away !== p.away || events[i - 1].home !== p.home));
  const winner = scores[scores.length - 1];
  const hold = events.findIndex(p => p.q === 4 && p.clock === '0:55' && p.down === 4 && p.to !== p.from);
  const instances = new WeakMap();
  const ico = path => '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="'+path+'"/></svg>';
  const play = ico('M6 3v18l15-9z'), pause = ico('M5 3h5v18H5zm9 0h5v18h-5z');
  function stadium() {
    let a='<rect width="600" height="236" fill="#127453"/>';
    for (let i=0;i<10;i++) a+='<rect x="'+(50+i*50)+'" width="25" height="236" fill="#fff" opacity=".056"/>';
    for (const [x,abbr,col] of [[0,'phi','#003f47'],[550,'dal','#002147']]) {
      a+='<rect x="'+x+'" width="50" height="236" fill="'+col+'"/>';
      for(let y=0;y<=236;y+=16) a+='<path d="M'+x+' '+y+'l50 -16" stroke="white" stroke-width="6" opacity=".028"/>';
      a+='<image href="'+marks[abbr]+'" x="'+(x+1)+'" y="94" width="48" height="48" style="filter:drop-shadow(0 0 2px white)"/>';
      for(const y of [58,179])a+='<text text-anchor="middle" fill="white" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="700" font-size="25" x="'+(x+25)+'" y="'+y+'" transform="rotate('+(x?90:-90)+' '+(x+25)+' '+y+')" opacity=".85" letter-spacing="2">'+abbr.toUpperCase()+'</text>';
    }
    let hash='';
    for(let i=0;i<=100;i++){
      const x=50+i*5;
      if (i%5===0) a+='<path d="M'+x+' 0v236" stroke="white" opacity="'+(i%100===0?1:i%10===0 ? .58 : .29)+'" stroke-width="'+(i%100===0?3:1.2)+'"/>';
      else for(const y of [2,93,136,229]) hash+='M'+x+' '+y+'v5';
      if (i%10===0&&i>0&&i<100) {
        for(const y of [35,216]) a+='<text x="'+x+'" y="'+y+'" text-anchor="middle" stroke="#13674e" stroke-width="3" paint-order="stroke" fill="#fff" opacity=".88" font-size="22" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="700" transform="'+(y===35?'rotate(180 '+x+' '+(y-7)+')':'')+'">'+Math.min(i,100-i)+'</text>';
      }
    }
    return a+'<path d="'+hash+'" stroke="white" stroke-opacity=".55"/><rect x="1" y="1" width="598" height="234" fill="none" stroke="white" opacity=".85" stroke-width="2"/>';
  }
  function spot(n) {return n===50?'50':n<50?'PHI '+n:'DAL '+(100-n)}
  function field(p) {
    const x=50+p.from*5, y=p.to==null?x:50+p.to*5, fg=p.fg,dir=p.team==='PHI'?1:-1;
    const target=x+dir*5*p.distance;
    const label=(p.down>0?['','1st','2nd','3rd','4th'][p.down]+' &amp; '+(target>=550||target<=50?'Goal':p.distance)+'  ·  ':'')+spot(p.from);
    const box=Math.max(6,Math.min(425,x-84));
    let fig='<path d="M'+x+' 0V236" stroke="#53dbff" stroke-width="3"/>';
    if(p.down>0&&target>50&&target<550) fig+='<path d="M'+target+' 0V236" stroke="#ffe45a" stroke-width="3"/>';
    if(y!==x){
      const shape=fg?'M'+x+' 118 Q'+((x+y)/2)+' 15 '+y+' 118':'M'+x+' 118H'+y;
      fig+='<path d="'+shape+'" fill="none" stroke="#03293b" stroke-width="9" opacity=".27"/><path d="'+shape+'" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" '+(fg?'stroke-dasharray="5 10"':'')+'/>';
      fig+='<circle cx="'+y+'" cy="118" r="9" fill="#ffde38" stroke="#092328" stroke-width="3"/>';
    }
    fig+='<g transform="translate('+x+' 118) rotate(-34)"><ellipse rx="14" ry="8" fill="#90390e" stroke="white" stroke-width="2.5"/><path d="M-7 0H7M-4 -3v6M0 -3v6M4 -3v6" stroke="white" stroke-width="1.7"/></g>';
    if(p.down>0)fig+='<rect x="'+(box)+'" y="149" width="169" height="30" rx="6" fill="#051d29" opacity=".96"/><text text-anchor="middle" x="'+(box+84)+'" y="170" font-size="18" font-weight="700" font-family="Inter,Archivo,system-ui,sans-serif" fill="white">'+label+'</text>';
    return fig;
  }
  function chart() {
    const path=events.map((p,i)=> (i?'L':'M')+i+' '+(100-p.wp)).join('');
    return '<path d="M0 50H194" stroke="currentColor" stroke-dasharray="2 2" stroke-width=".6" opacity=".24"/>'+
      '<path d="'+path+'V100H0Z" fill="#0ab49b" opacity=".14"/><path d="'+path+'" fill="none" stroke="#069580" stroke-width="2.4" vector-effect="non-scaling-stroke"/>'+
      quarters.slice(1).map(i=>'<path d="M'+i+' 0V100" stroke="currentColor" stroke-width=".65" opacity=".18"/>').join('');
  }

  function markup() {
    return `<style>${css}</style>
      <section class="rpl" aria-label="Thanksgiving replay, Philadelphia Eagles at Dallas Cowboys">
        <div class="rplMeta">
          <span>Game replay</span><span>Nov 26, 2026</span><span class="rplN"></span>
        </div>
        <div class="rplBoard">
          <div class="rplTeam"><img alt="" src="${marks.phi}"><span>PHI</span><b class="rplAway"></b></div>
          <div class="rplClk"></div>
          <div class="rplTeam"><b class="rplHome"></b><span>DAL</span><img alt="" src="${marks.dal}"></div>
        </div>
        <svg class="rplField" viewBox="0 0 600 236" role="img" aria-label="Field position">
          ${stadium()}<g class="rplFigure"></g>
        </svg>
        <div class="rplCaption" aria-live="polite" aria-atomic="true"></div>
        <div class="rplStats">PHI win probability <b class="rplWP"></b><span class="rplDelta"></span></div>
        <div class="rplPlot">
          <svg viewBox="0 -3 ${last} 106" preserveAspectRatio="none" aria-hidden="true">${chart()}</svg>
          <div class="rplCursor"><i class="rplPoint"></i></div>
          <input aria-label="Scrub through the game" class="rplRange" type="range" min="0" max="${last}" step="1">
        </div>
        <div class="rplControls">
          <button type="button" class="rplPrev" aria-label="Previous event" data-act="prev">${ico('M4 5h2v14H4zM19 5L8 12l11 7z')}</button>
          <button type="button" class="rplPlay" aria-label="Play replay" data-act="play"></button>
          <button type="button" class="rplNext" aria-label="Next event" data-act="next">${ico('M18 5h2v14h-2zM5 5l11 7-11 7z')}</button>
          <button type="button" class="rplScore" data-act="score"></button>
          <button type="button" data-act="${winner}">Winning FG</button>
        </div>
        <div class="rplJumps">
          ${quarters.map((n,i) => `<button type="button" class="rplQ" data-act="${n}">Q${i+1}</button>`).join('')}
          <button type="button" data-act="${hold}">4th &amp; 1</button>
          <button type="button" data-act="${last}">Final</button>
        </div>
        <div class="rplDrive">
          <button type="button" class="rplBack" data-act="back">Prior drive</button>
          <span class="rplCount"></span>
          <button type="button" class="rplForward" data-act="forward">Next drive</button>
        </div>
        <details class="rplNote">
          <summary>ESPN play-by-play &amp; win estimates</summary>
          <p>Historical replay of ESPN game 401873080. The 195 events include stoppages. Touchdown scores include conversions.</p>
          <p>Drag across the chart to move one event at a time. Each percentage is ESPN’s win estimate for Philadelphia after that event. The change from the previous event is in percentage points (pp).</p>
          <p>The field shows the start and end spots schematically. Blue marks the ball’s starting point and yellow marks the line to gain. The dotted arc represents a made kick.</p>
        </details>
      </section>`;
  }

  function mount(host) {
    if (!host || typeof host.attachShadow !== 'function') return;
    const previous = instances.get(host);
    if (previous && previous.section.parentNode === host.shadowRoot) return previous.clear;
    if (previous) previous.clear();

    const shadow = host.shadowRoot || host.attachShadow({mode: 'open'});
    shadow.innerHTML = markup();
    const section = shadow.querySelector('.rpl');
    const find = suffix => section.querySelector('.rpl' + suffix);
    const put = (suffix, value) => { find(suffix).textContent = value; };
    const range = find('Range');
    let pos = winner;
    let timer = null;

    function paint() {
      const p = events[pos], previousEvent = events[pos - 1];
      const delta = previousEvent ? Math.round((p.wp - previousEvent.wp) * 100) / 100 : 0;
      const period = pos === last ? 'Final' : 'Q' + p.q + ' ' + p.clock;
      put('Away', p.away);
      put('Home', p.home);
      put('Clk', period);
      put('Caption', p.text);
      put('WP', p.wp + '%');
      put('Delta', previousEvent ? (delta > 0 ? '+' : '') + delta + ' pp' : '');
      put('N', (pos + 1) + ' / ' + events.length);
      put('Count', 'Drive ' + p.drive + ' of ' + drives.length);
      put('Score', pos >= winner ? 'First score' : 'Next score');
      find('Figure').innerHTML = field(p);
      find('Field').setAttribute('aria-label', p.team + ' at ' + spot(p.from) + '. ' + p.text);
      find('Cursor').style.left = pos / last * 100 + '%';
      find('Point').style.top = (100 - p.wp) + '%';
      range.value = pos;
      range.setAttribute('aria-valuetext', period + ', Eagles ' + p.away + ', Cowboys ' + p.home +
        ', ' + p.text + ' Philadelphia win estimate ' + p.wp + '%.');
      const toggle = find('Play');
      toggle.innerHTML = timer === null ? play : pause;
      toggle.setAttribute('aria-label', timer === null ? 'Play replay' : 'Pause replay');
      find('Prev').disabled = pos === 0;
      find('Next').disabled = pos === last;
      find('Back').disabled = p.drive === 1;
      find('Forward').disabled = p.drive === drives.length;
      section.querySelectorAll('.rplQ').forEach((b,i) => b.setAttribute('aria-pressed', String(p.q === i + 1)));
    }
    function stop() {
      if (timer !== null) root.clearInterval(timer);
      timer = null;
    }
    function act(action) {
      const playing = timer !== null;
      stop();
      switch (action) {
        case 'play':
          if (playing) break;
          if (pos === last) pos = 0;
          timer = root.setInterval(() => {
            if (!host.isConnected || !section.isConnected || host.ownerDocument.hidden || !section.getClientRects().length) {
              stop();
            } else if (++pos === last) {
              stop();
            }
            paint();
          }, 1550);
          break;
        case 'next': pos = Math.min(last, pos + 1); break;
        case 'prev': pos = Math.max(0, pos - 1); break;
        case 'score': pos = scores.find(i => i > pos) ?? scores[0]; break;
        case 'back': pos = drives[events[pos].drive - 2] ?? pos; break;
        case 'forward': pos = drives[events[pos].drive] ?? pos; break;
        default:
          if (!Number.isInteger(+action)) return;
          pos = Math.max(0, Math.min(last, +action));
      }
      paint();
    }
    function click(event) {
      const button = event.target.closest('button[data-act]');
      if (button && !button.disabled) act(button.dataset.act);
    }
    function scrub() { act(range.valueAsNumber); }
    function clear() {
      stop();
      section.removeEventListener('click', click);
      range.removeEventListener('input', scrub);
      if (instances.get(host)?.section === section) {
        instances.delete(host);
        shadow.replaceChildren();
      }
    }
    section.addEventListener('click', click);
    range.addEventListener('input', scrub);
    instances.set(host, {section, clear});
    paint();
    return clear;
  }

  root.HubReplay = Object.freeze({mount});
})(window);
