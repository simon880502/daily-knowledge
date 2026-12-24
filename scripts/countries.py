# ISO 3166-1 alpha-2（小寫，給 flagcdn 用）與中文名。
_RAW = """
af 阿富汗|al 阿爾巴尼亞|dz 阿爾及利亞|ad 安道爾|ao 安哥拉|ag 安地卡及巴布達|ar 阿根廷|am 亞美尼亞|au 澳洲|at 奧地利|az 亞塞拜然
bs 巴哈馬|bh 巴林|bd 孟加拉|bb 巴貝多|by 白俄羅斯|be 比利時|bz 貝里斯|bj 貝南|bt 不丹|bo 玻利維亞|ba 波士尼亞與赫塞哥維納|bw 波札那
br 巴西|bn 汶萊|bg 保加利亞|bf 布吉納法索|bi 蒲隆地|cv 維德角|kh 柬埔寨|cm 喀麥隆|ca 加拿大|cf 中非|td 查德|cl 智利|cn 中國
co 哥倫比亞|km 葛摩|cg 剛果共和國|cd 剛果民主共和國|cr 哥斯大黎加|ci 象牙海岸|hr 克羅埃西亞|cu 古巴|cy 賽普勒斯|cz 捷克
dk 丹麥|dj 吉布地|dm 多米尼克|do 多明尼加|ec 厄瓜多|eg 埃及|sv 薩爾瓦多|gq 赤道幾內亞|er 厄利垂亞|ee 愛沙尼亞|sz 史瓦帝尼
et 衣索比亞|fj 斐濟|fi 芬蘭|fr 法國|ga 加彭|gm 甘比亞|ge 喬治亞|de 德國|gh 迦納|gr 希臘|gd 格瑞那達|gt 瓜地馬拉|gn 幾內亞
gw 幾內亞比索|gy 蓋亞那|ht 海地|hn 宏都拉斯|hu 匈牙利|is 冰島|in 印度|id 印尼|ir 伊朗|iq 伊拉克|ie 愛爾蘭|il 以色列|it 義大利
jm 牙買加|jp 日本|jo 約旦|kz 哈薩克|ke 肯亞|ki 吉里巴斯|kp 北韓|kr 南韓|kw 科威特|kg 吉爾吉斯|la 寮國|lv 拉脫維亞|lb 黎巴嫩
ls 賴索托|lr 賴比瑞亞|ly 利比亞|li 列支敦斯登|lt 立陶宛|lu 盧森堡|mg 馬達加斯加|mw 馬拉威|my 馬來西亞|mv 馬爾地夫|ml 馬利
mt 馬爾他|mh 馬紹爾群島|mr 茅利塔尼亞|mu 模里西斯|mx 墨西哥|fm 密克羅尼西亞|md 摩爾多瓦|mc 摩納哥|mn 蒙古|me 蒙特內哥羅
ma 摩洛哥|mz 莫三比克|mm 緬甸|na 納米比亞|nr 諾魯|np 尼泊爾|nl 荷蘭|nz 紐西蘭|ni 尼加拉瓜|ne 尼日|ng 奈及利亞|mk 北馬其頓
no 挪威|om 阿曼|pk 巴基斯坦|pw 帛琉|pa 巴拿馬|pg 巴布亞紐幾內亞|py 巴拉圭|pe 秘魯|ph 菲律賓|pl 波蘭|pt 葡萄牙|qa 卡達
ro 羅馬尼亞|ru 俄羅斯|rw 盧安達|kn 聖克里斯多福及尼維斯|lc 聖露西亞|vc 聖文森及格瑞那丁|ws 薩摩亞|sm 聖馬利諾|st 聖多美普林西比
sa 沙烏地阿拉伯|sn 塞內加爾|rs 塞爾維亞|sc 塞席爾|sl 獅子山|sg 新加坡|sk 斯洛伐克|si 斯洛維尼亞|sb 索羅門群島|so 索馬利亞
za 南非|ss 南蘇丹|es 西班牙|lk 斯里蘭卡|sd 蘇丹|sr 蘇利南|se 瑞典|ch 瑞士|sy 敘利亞|tw 台灣|tj 塔吉克|tz 坦尚尼亞|th 泰國
tl 東帝汶|tg 多哥|to 東加|tt 千里達及托巴哥|tn 突尼西亞|tr 土耳其|tm 土庫曼|tv 吐瓦魯|ug 烏干達|ua 烏克蘭|ae 阿拉伯聯合大公國
gb 英國|us 美國|uy 烏拉圭|uz 烏茲別克|vu 萬那杜|va 梵蒂岡|ve 委內瑞拉|vn 越南|ye 葉門|zm 尚比亞|zw 辛巴威|ps 巴勒斯坦
"""
COUNTRIES = [tuple(x.strip().split(" ", 1)) for x in _RAW.replace("\n", "|").split("|") if x.strip()]
