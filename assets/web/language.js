'use strict';
// Capture only the built-in UI before any local filenames or pet names are loaded.
const messages = {
  '防遮挡':'Keep clear','自动让位':'Auto step aside','阅读测试':'Reading test',
  '隐藏 10 秒':'Hide for 10s','立即恢复':'Show now',
  '隐藏快捷键':'Hide shortcut','更改快捷键':'Change shortcut','按下新按键':'Press keys',
  '按下按键或组合键，Esc 取消。':'Press a key or combination. Esc cancels.',
  '试试字母、数字或功能键。':'Try a letter, number or function key.',
  '轻按隐藏 10 秒，再按恢复。长按松开即恢复。':'Tap to hide for 10 seconds, tap again to restore. Hold and release for a quick peek.',
  '三花观察日记':'Calico field notes',
  '刚坐到电脑前，回车键就被一只爪子占领了。':'I sat down. A small paw claimed the Return key.',
  '文稿里多了一行「喵喵喵」，作者不详。':'A new line in my draft reads “Meow.” Author unknown.',
  '窗台上来了一只麻雀，今天的会就开到这里。':'A sparrow landed on the sill. Meeting adjourned.',
  '宠物画廊':'Pet Gallery','关闭画廊':'Close gallery','目录来源':'Catalog source','本地':'Local',
  '搜索宠物':'Search pets','刷新目录':'Refresh catalog','选择 Pets 文件夹':'Choose Pets folder',
  '仅在本页试养，不会安装到 Mac':'Trials stay in this tab. Nothing is installed on your Mac.',
  '窗口避让 · 模拟':'Window simulation','黑名单窗口':'Excluded window','全屏隐藏':'Hide in full screen',
  '移入试试，移出后继续跟随':'Point inside, then leave to resume following.',
  '该角色会暂时隐藏，移出后恢复':'This pet hides while the pointer is inside.',
  '退出模拟':'End simulation','请 Agent 定制动作':'Request an animation',
  '描述动作，复制需求给 Codex 在工程里制作':'Describe the motion and paste the request into Codex for your project.',
  '触发方式':'Trigger','菜单播放':'Menu','单击':'Click','双击':'Double-click','右键':'Right-click','复制需求':'Copy request',
  '动作需求':'Animation request','已复制，粘贴到 Codex 即可':'Copied. Paste into Codex.',
  '请复制选中的需求给 Codex':'Copy the selected request to Codex.',
  '动作调试':'Motion lab','还原角色设置':'Reset this pet','收起动作调试':'Close motion lab',
  '动作预览':'Motion preview','跳转到帧':'Seek frame','替代帧':'Fallback',
  '帧号':'Frame','动作':'Motion','上一帧':'Previous frame','下一帧':'Next frame','播放速度':'Playback speed',
  '性格设置':'Behavior settings','预设':'Preset','自定义':'Custom','试一试':'Try it',
  '性格':'Personality','拖动':'Drag','道具':'Prop','导出角色设置':'Export settings.json',
  'Neko Cursor Studio · 桌面预览':'Neko Cursor Studio · Desktop preview',
  '角色切换':'Choose a pet','向左浏览角色':'Scroll pets left','上一位':'Previous',
  '预览角色':'Pets','向右浏览角色':'Scroll pets right','下一位':'Next',
  '拖入或选择 .neko 角色包或 PNG':'Drop or choose a .neko pack or PNG',
  '松开试养':'Drop to try a pet','仅在本页预览，不会安装':'Session only · Nothing will be installed',
  '结束试养':'End trial','试养中':'Trying','导出 .neko':'Export .neko','导出设置':'Export JSON',
  '导出角色包':'Export pet pack','正在校验':'Checking','正在打包':'Exporting',
  '请选择 .neko 或 PNG 文件':'Choose a .neko pack or PNG','已结束试养':'Trial finished',
  '请等待当前操作完成':'Please wait for the current task to finish',
  '鼠标宠物测试桌面':'Pet playground','小鱼干.txt':'Treats.txt','重命名文件':'Rename file',
  '单击选择':'Click to select','双击改名':'Double-click to rename','按住拖动':'Drag to move',
  '重置文件名和位置':'Reset file name and position','重新命名':'Rename','还原位置':'Reset position',
  '预览设置':'Settings','展开预览设置':'Open settings','恢复默认设置':'Restore defaults',
  '收起预览设置':'Hide settings','收起预览设置（Esc）':'Hide settings (Esc)',
  '角色大小':'Pet size','小':'Small','中':'Medium','大':'Large',
  '保留系统指针':'Show system pointer','显示光点':'Show dot',
  '自定义光点':'Customize dot','光点色值':'Dot hex color','输入十六进制色值':'Enter a hex color',
  '请输入有效色值，如 #2586FF':'Enter a hex color like #2586FF',
  '颜色':'Color','不透明度':'Opacity','自定义颜色':'Custom color',
  '红色':'Red','橙色':'Orange','绿色':'Green','蓝色':'Blue','紫色':'Purple','粉色':'Pink',
  '已恢复默认设置':'Defaults restored','无法加载角色图像':'Could not load pet image',
  '角色加载失败':'Could not load pet','新角色':'New pet','请使用可读取的 PNG 图片':'Choose a readable PNG',
  '名称不能包含 / 或冒号':'Names cannot contain / or :','已保留原文件名':'Kept the original name',
  '文件已重置':'File reset','有动画帧无法读取':'Could not load animation frame'
};
const languageKey='neko.studio.language';
let lang=navigator.language.toLowerCase().startsWith('zh')?'zh':'en';
try{lang=localStorage.getItem(languageKey)||lang;}catch{}
const queryLang=new URLSearchParams(location.search).get('lang');
if(['en','zh'].includes(queryLang))lang=queryLang;
const translate=key=>lang==='en'&&Object.hasOwn(messages,key)?messages[key]:key;
const petLabel=actor=>lang==='en'&&actor.english?actor.english:actor.name;
const bindings=[];
const texts=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT);
while(texts.nextNode()){
  const node=texts.currentNode;
  if(node.parentElement.matches('script,style')||node.parentElement.id==='title')continue;
  const key=node.nodeValue.trim();
  if(Object.hasOwn(messages,key))bindings.push(()=>{node.nodeValue=translate(key);});
}
for(const el of document.querySelectorAll('[aria-label],[title]')){
  for(const attr of ['aria-label','title']){
    const key=el.getAttribute(attr);
    if(Object.hasOwn(messages,key))bindings.push(()=>el.setAttribute(attr,translate(key)));
  }
}
function renderLanguage(){
  document.documentElement.lang=lang==='zh'?'zh-CN':'en';
  for(const apply of bindings)apply();
  const button=document.getElementById('language');
  button.textContent=lang==='zh'?'EN':'中文';
  button.title=lang==='zh'?'English':'简体中文';
  button.setAttribute('aria-label',button.title);
}
function switchLanguage(){
  lang=lang==='en'?'zh':'en';
  try{localStorage.setItem(languageKey,lang);}catch{}
  renderLanguage();
}
renderLanguage();
document.getElementById('title').textContent=translate('小鱼干.txt');
