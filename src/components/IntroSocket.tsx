// Studio 256 Modern Connector. Scale the 1200-unit master to the 512-unit logo.
// The cartridge slides behind the raised rim and in front of the keyed guides.
const mount = "translate(256 458) scale(.42666667)";
const pins = [270, 330, 390, 450, 510, 570, 630, 750, 810, 870, 930];
const rim = "M205 0Q223 0 223 -17V-23Q223 -38 238 -38H962Q977 -38 977 -23V-17Q977 0 995 0Z";
const body = "M115 5Q115 0 120 0H1080Q1085 0 1085 5V94Q1085 140 1039 140H161Q115 140 115 94Z";

export function SocketRear() {
  return <g transform={mount}>
    <defs>
      <linearGradient id="deck" x2="0" y2="1">
        <stop offset="0%" stopColor="#5a5f6b"/>
        <stop offset="2%" stopColor="#7e8592"/>
        <stop offset="5%" stopColor="#555c69"/>
        <stop offset="29%" stopColor="#383e4c"/>
        <stop offset="80%" stopColor="#171c26"/>
        <stop offset="100%" stopColor="#080b10"/>
      </linearGradient>
      <linearGradient id="mouth" x2="0" y2="1">
        <stop offset="0%" stopColor="#050509"/>
        <stop offset="62%" stopColor="#08080b"/>
        <stop offset="100%" stopColor="#30313b"/>
      </linearGradient>
      <linearGradient id="guide" x2="0" y2="1">
        <stop offset="0%" stopColor="#b3b2b5"/>
        <stop offset="18%" stopColor="#7d808e"/>
        <stop offset="32%" stopColor="#5f646d"/>
        <stop offset="100%" stopColor="#3b3d45"/>
      </linearGradient>
      <linearGradient id="base" x2="0" y2="1">
        <stop offset="0%" stopColor="#7a7f8b"/>
        <stop offset="2%" stopColor="#9297a4"/>
        <stop offset="4%" stopColor="#646877"/>
        <stop offset="12%" stopColor="#494e5c"/>
        <stop offset="35%" stopColor="#373b49"/>
        <stop offset="74%" stopColor="#303441"/>
        <stop offset="91%" stopColor="#232731"/>
        <stop offset="98%" stopColor="#11141c"/>
        <stop offset="100%" stopColor="#0d0f15"/>
      </linearGradient>
      <linearGradient id="baseShine" x2="1" y2="0">
        <stop offset="0%" stopColor="#03040a" stopOpacity="0.47"/>
        <stop offset="1.3%" stopColor="#03040a" stopOpacity="0.06"/>
        <stop offset="4%" stopColor="#f5f7ff" stopOpacity="0.06"/>
        <stop offset="15%" stopColor="#e0eaff" stopOpacity="0"/>
        <stop offset="85%" stopColor="#f1f4fc" stopOpacity="0"/>
        <stop offset="96%" stopColor="#eeefff" stopOpacity="0.05"/>
        <stop offset="99%" stopColor="#03040a" stopOpacity="0.13"/>
        <stop offset="100%" stopColor="#03040a" stopOpacity="0.48"/>
      </linearGradient>
      <linearGradient id="unlit" x2="0" y2="1">
        <stop offset="0%" stopColor="#10181d"/>
        <stop offset="93%" stopColor="#242d34"/>
        <stop offset="100%" stopColor="#3a4449"/>
      </linearGradient>
      <linearGradient id="led" x2="0" y2="1">
        <stop offset="0%" stopColor="#45d694"/>
        <stop offset="42%" stopColor="#8af9b2"/>
        <stop offset="100%" stopColor="#2bef98"/>
      </linearGradient>
    </defs>
    <g className="cart-etch" stroke="#dedcd8" strokeWidth="5" fill="none">
      <path d="M115 7Q115 -33 161 -33H216V-54Q216 -78 240 -78H960Q984 -78 984 -54V-33H1039Q1085 -33 1085 7" pathLength={1} className="trace-draw" />
      <path d="M223 -35V-47Q223 -62 238 -62H962Q977 -62 977 -47V-35" pathLength={1} className="trace-draw" />
      <path d={rim} pathLength={1} className="trace-draw" />
      <path d={body} pathLength={1} className="trace-draw" />
      <path d="M170 59h52M978 59h52" className="pin-etch" />
      <g className="pin-etch" stroke="#ebc96b">
        {pins.map(x => <path key={x} d={`M${x} -55v13`} />)}
      </g>
    </g>
    <g className="socket-metal">
      <rect x="115" y="-33" width="970" height="173" rx="46" fill="url(#deck)"/>
      <rect x="216" y="-78" width="768" height="128" rx="24" fill="url(#deck)"/>
      <rect x="222" y="-61" width="756" height="68" rx="15" fill="#8f939f" opacity="0.54"/>
      <rect x="222" y="-62" width="756" height="65" rx="15" fill="#14151d"/>
      <rect x="225" y="-60" width="750" height="61" rx="13" fill="url(#mouth)"/>
      {pins.map(x => <g key={x}>
        <rect x={x - 9} y="-56" width="18" height="16" rx="2" fill="#574239" />
        <rect x={x - 8} y="-56" width="16" height="6" rx="2" fill="#b99a63" opacity=".8" />
      </g>)}
      <rect x="678" y="-61" width="24" height="30" rx="4" fill="url(#guide)"/>
    </g>
  </g>;
}

export function SocketFront() {
  return <g className="socket-metal" transform={mount}>
    <path d={rim} fill="url(#base)" />
    <path d={rim} fill="url(#baseShine)" />
    <path d={body} fill="url(#base)" />
    <path d={body} fill="url(#baseShine)" />
    <rect x="138" y="3" width="924" height="1" rx="0" fill="#e3e8f2" opacity="0.39"/>
    {[170, 978].map(x => <g key={x} transform={`translate(${x} 0)`}>
      <rect x="-3" y="53" width="58" height="16" rx="8" fill="#a6a8b2" opacity=".21" />
      <rect x="-3" y="51" width="58" height="16" rx="8" fill="#0e1119" />
      <rect y="54" width="52" height="10" rx="5" fill="url(#unlit)" />
      <g className="contact-on">
        <rect y="54" width="52" height="10" rx="5" fill="url(#led)" />
        <rect x="4" y="55" width="44" height="2" rx="1" fill="#caffdc" opacity=".9" />
      </g>
    </g>)}
  </g>;
}
