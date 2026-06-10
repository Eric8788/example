import fs from "node:fs/promises";
import path from "node:path";
import { Workbook, SpreadsheetFile } from "@oai/artifact-tool";

const outputDir = path.resolve("outputs/0478_knowledge_points");

const rows = [
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.1", "理解计算机为何用二进制表示所有数据", "Why computers use binary to represent all data", "用于标记解释 all data must be converted to binary, processed/stored by computer 的题目。", "binary; data representation; registers; logic gates"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.2a", "十进制、二进制、十六进制的进位制概念", "Denary, binary and hexadecimal number systems", "用于标记 base 10/base 2/base 16、位值、整数表示等题目。", "denary; binary; hexadecimal; base"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.2b-i", "正整数十进制与二进制互相转换", "Convert between positive denary and positive binary", "用于标记 denary to binary 或 binary to denary，最大 16-bit 的转换题。", "conversion; denary; binary; positive integer"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.2b-ii", "正整数十进制与十六进制互相转换", "Convert between positive denary and positive hexadecimal", "用于标记 denary to hexadecimal 或 hexadecimal to denary 的转换题。", "conversion; denary; hexadecimal"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.2b-iii", "正整数十六进制与二进制互相转换", "Convert between positive hexadecimal and positive binary", "用于标记 hex nibble 分组、hex to binary、binary to hex 的转换题。", "conversion; hexadecimal; binary; nibble"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.3", "十六进制的用途和优势", "Uses and benefits of hexadecimal representation", "用于标记颜色代码、MAC 地址、内存地址、错误码等 hex 使用场景和原因。", "hexadecimal; HTML colour; MAC address; memory address"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.4a", "两个正 8-bit 二进制整数相加", "Add two positive 8-bit binary integers", "用于标记二进制加法、进位、8-bit 结果计算。", "binary addition; carry; 8-bit"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.4b", "二进制加法中的溢出", "Overflow in binary addition", "用于标记 overflow 的定义、发生原因、超出可表示范围的题目。", "overflow; binary addition; range"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.5", "逻辑左移和逻辑右移", "Logical left and right binary shifts", "用于标记 positive 8-bit integer 的 logical shift 操作。", "logical shift; left shift; right shift"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.5", "多次逻辑移位与移出位丢失", "Multiple shifts and bits lost from the register", "用于标记多位 shift、末端 bits lost、另一端补 0 的题目。", "multiple shifts; lost bits; zero fill"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.5", "逻辑移位对正整数数值的影响", "Effect of logical shifts on positive binary integers", "用于标记左移乘法、右移除法、MSB/LSB 丢失对数值影响的题目。", "shift effect; multiply; divide; MSB; LSB"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.6", "用 two's complement 表示正 8-bit 整数", "Represent positive 8-bit integers in two's complement", "用于标记正数 denary/binary 与 8-bit two's complement 互转。", "two's complement; positive; 8-bit"],
  ["Paper 1", "1 Data representation", "1.1 Number systems", "1.1.6", "用 two's complement 表示负 8-bit 整数", "Represent negative 8-bit integers in two's complement", "用于标记负数 denary/binary 与 8-bit two's complement 互转。", "two's complement; negative; 8-bit"],

  ["Paper 1", "1 Data representation", "1.2 Text, sound and images", "1.2.1", "文本如何转换为二进制表示", "How text is represented in binary", "用于标记 character is encoded as binary、text representation 的题目。", "text; character; binary"],
  ["Paper 1", "1 Data representation", "1.2 Text, sound and images", "1.2.1", "ASCII 字符集", "ASCII character set", "用于标记 ASCII 的用途、字符编码、位数限制等题目。", "ASCII; character set"],
  ["Paper 1", "1 Data representation", "1.2 Text, sound and images", "1.2.1", "Unicode 字符集", "Unicode character set", "用于标记 Unicode 支持更多字符、语言和符号的题目。", "Unicode; character set; languages"],
  ["Paper 1", "1 Data representation", "1.2 Text, sound and images", "1.2.1", "ASCII 与 Unicode 的比较", "Compare ASCII and Unicode", "用于标记 Unicode 需要更多 bits、范围更广等比较题。", "ASCII vs Unicode; bits per character"],
  ["Paper 1", "1 Data representation", "1.2 Text, sound and images", "1.2.2", "声音采样与二进制表示", "Sound sampling and binary representation", "用于标记 sound wave is sampled and converted to binary 的题目。", "sound; sampling; binary"],
  ["Paper 1", "1 Data representation", "1.2 Text, sound and images", "1.2.2", "Sample rate 的含义和影响", "Sample rate and its effects", "用于标记每秒样本数、sample rate 对音质和文件大小影响。", "sample rate; audio quality; file size"],
  ["Paper 1", "1 Data representation", "1.2 Text, sound and images", "1.2.2", "Sample resolution 的含义和影响", "Sample resolution and its effects", "用于标记 bits per sample、sample resolution 对音质和文件大小影响。", "sample resolution; bit depth; file size"],
  ["Paper 1", "1 Data representation", "1.2 Text, sound and images", "1.2.3", "图像像素与二进制表示", "Pixels and binary representation of images", "用于标记 image as pixels converted to binary 的题目。", "image; pixels; binary"],
  ["Paper 1", "1 Data representation", "1.2 Text, sound and images", "1.2.3", "图像 resolution 的含义和影响", "Image resolution and its effects", "用于标记 pixels 数量、resolution 对图像质量和文件大小影响。", "image resolution; pixels; file size"],
  ["Paper 1", "1 Data representation", "1.2 Text, sound and images", "1.2.3", "Colour depth 的含义和影响", "Colour depth and its effects", "用于标记每个颜色所用 bits、colour depth 对质量和文件大小影响。", "colour depth; bits per colour; file size"],

  ["Paper 1", "1 Data representation", "1.3 Data storage and compression", "1.3.1", "数据存储单位 bit、nibble、byte", "Storage units: bit, nibble and byte", "用于标记基础数据单位和 8 bits = 1 byte 等题目。", "bit; nibble; byte"],
  ["Paper 1", "1 Data representation", "1.3 Data storage and compression", "1.3.1", "二进制存储单位 KiB 到 EiB", "Binary storage units from KiB to EiB", "用于标记 KiB, MiB, GiB, TiB, PiB, EiB 及 1024 进制换算。", "KiB; MiB; GiB; TiB; PiB; EiB; 1024"],
  ["Paper 1", "1 Data representation", "1.3 Data storage and compression", "1.3.1", "按指定单位进行存储容量换算", "Convert storage sizes using specified units", "用于标记必须用 1024 而不是 1000、答案单位按题目要求的计算。", "storage conversion; units; 1024"],
  ["Paper 1", "1 Data representation", "1.3 Data storage and compression", "1.3.2", "计算图像文件大小", "Calculate image file size", "用于标记 image resolution x colour depth 等文件大小计算。", "image file size; resolution; colour depth"],
  ["Paper 1", "1 Data representation", "1.3 Data storage and compression", "1.3.2", "计算声音文件大小", "Calculate sound file size", "用于标记 sample rate x sample resolution x duration 等音频大小计算。", "sound file size; sample rate; sample resolution; duration"],
  ["Paper 1", "1 Data representation", "1.3 Data storage and compression", "1.3.3", "数据压缩的目的和必要性", "Purpose and need for data compression", "用于标记减少文件大小、节省空间、减少带宽和传输时间的题目。", "compression; bandwidth; storage; transmission time"],
  ["Paper 1", "1 Data representation", "1.3 Data storage and compression", "1.3.4", "Lossy compression 的原理和影响", "Lossy compression methods and effects", "用于标记永久删除数据、降低 resolution/colour depth/sample rate/sample resolution 的题目。", "lossy compression; permanent data loss"],
  ["Paper 1", "1 Data representation", "1.3 Data storage and compression", "1.3.4", "Lossless compression 与 RLE", "Lossless compression and run length encoding", "用于标记无永久数据丢失、RLE 等 lossless 方法的题目。", "lossless compression; RLE; run length encoding"],
  ["Paper 1", "1 Data representation", "1.3 Data storage and compression", "1.3.4", "Lossy 与 lossless 的比较和适用场景", "Compare lossy and lossless compression", "用于标记在给定场景中选择压缩方法并解释优缺点。", "lossy vs lossless; suitability"],

  ["Paper 1", "2 Data transmission", "2.1 Types and methods of data transmission", "2.1.1a", "数据传输前会被拆分成 packets", "Data is broken into packets for transmission", "用于标记 packetisation、large message split into packets 的题目。", "packets; packetisation; transmission"],
  ["Paper 1", "2 Data transmission", "2.1 Types and methods of data transmission", "2.1.1b", "Packet 的结构", "Packet structure", "用于标记 packet header, payload, trailer 的题目。", "packet header; payload; trailer"],
  ["Paper 1", "2 Data transmission", "2.1 Types and methods of data transmission", "2.1.1b", "Packet header 内容", "Packet header contents", "用于标记 destination address, packet number, originator address 的题目。", "destination address; packet number; originator address"],
  ["Paper 1", "2 Data transmission", "2.1 Types and methods of data transmission", "2.1.1c", "Packet switching 过程", "Packet switching process", "用于标记不同 packet 可走不同路径、router 控制路径、乱序到达后重排的题目。", "packet switching; router; route; reordering"],
  ["Paper 1", "2 Data transmission", "2.1 Types and methods of data transmission", "2.1.2", "Serial 与 parallel data transmission", "Serial and parallel data transmission", "用于标记 serial/parallel 的定义、优缺点、场景适用性。", "serial; parallel; advantages; disadvantages"],
  ["Paper 1", "2 Data transmission", "2.1 Types and methods of data transmission", "2.1.2", "Simplex data transmission", "Simplex transmission", "用于标记单向传输及场景适用性。", "simplex"],
  ["Paper 1", "2 Data transmission", "2.1 Types and methods of data transmission", "2.1.2", "Half-duplex data transmission", "Half-duplex transmission", "用于标记双向但不能同时传输及场景适用性。", "half-duplex"],
  ["Paper 1", "2 Data transmission", "2.1 Types and methods of data transmission", "2.1.2", "Full-duplex data transmission", "Full-duplex transmission", "用于标记双向同时传输及场景适用性。", "full-duplex"],
  ["Paper 1", "2 Data transmission", "2.1 Types and methods of data transmission", "2.1.2b", "根据场景选择合适的数据传输方法", "Choose a suitable transmission method for a scenario", "用于标记比较 serial/parallel/simplex/half-duplex/full-duplex 并选型。", "suitability; scenario; transmission method"],
  ["Paper 1", "2 Data transmission", "2.1 Types and methods of data transmission", "2.1.3", "USB interface 的用途和传输方式", "USB interface use for data transmission", "用于标记 USB 连接设备、传输数据、接口作用的题目。", "USB; interface; data transmission"],
  ["Paper 1", "2 Data transmission", "2.1 Types and methods of data transmission", "2.1.3", "USB interface 的优点和缺点", "Benefits and drawbacks of USB", "用于标记 USB 的 benefits/drawbacks 和场景适用性。", "USB; benefits; drawbacks"],

  ["Paper 1", "2 Data transmission", "2.2 Methods of error detection", "2.2.1", "传输后检查错误的需要和错误成因", "Need for error checking and causes of errors", "用于标记 interference、data loss、data gain、data change 等传输错误。", "error detection; interference; data loss; data gain; data change"],
  ["Paper 1", "2 Data transmission", "2.2 Methods of error detection", "2.2.2", "Parity check: odd/even parity", "Parity check using odd and even parity", "用于标记奇偶校验位、odd/even parity 的过程题。", "parity check; odd parity; even parity"],
  ["Paper 1", "2 Data transmission", "2.2 Methods of error detection", "2.2.2", "Parity byte 和 parity block check", "Parity byte and parity block check", "用于标记二维奇偶校验、block parity、parity byte 的题目。", "parity byte; parity block check"],
  ["Paper 1", "2 Data transmission", "2.2 Methods of error detection", "2.2.2", "Checksum error detection", "Checksum error detection", "用于标记 checksum 生成、发送、接收端比较的过程题。", "checksum"],
  ["Paper 1", "2 Data transmission", "2.2 Methods of error detection", "2.2.2", "Echo check error detection", "Echo check error detection", "用于标记接收端回传数据、发送端比较的过程题。", "echo check"],
  ["Paper 1", "2 Data transmission", "2.2 Methods of error detection", "2.2.3", "Check digit 检测数据输入错误", "Check digit for detecting data entry errors", "用于标记 check digit 的目的、计算/验证思路。", "check digit; data entry error"],
  ["Paper 1", "2 Data transmission", "2.2 Methods of error detection", "2.2.3", "Check digit 的应用：ISBN 和 bar code", "Check digit examples: ISBN and bar codes", "用于标记 ISBN、bar code 中 check digit 的使用。", "ISBN; barcode; check digit"],
  ["Paper 1", "2 Data transmission", "2.2 Methods of error detection", "2.2.4", "ARQ、acknowledgement 与 timeout", "Automatic repeat query with acknowledgements and timeout", "用于标记 positive/negative acknowledgement、timeout、重发数据的过程题。", "ARQ; acknowledgement; timeout; retransmission"],

  ["Paper 1", "2 Data transmission", "2.3 Encryption", "2.3.1", "数据传输时加密的需要和目的", "Need and purpose of encryption during transmission", "用于标记保护数据、避免 intercepted data 被理解的题目。", "encryption; security; transmission"],
  ["Paper 1", "2 Data transmission", "2.3 Encryption", "2.3.2", "Symmetric encryption", "Symmetric encryption", "用于标记同一密钥加密和解密的题目。", "symmetric encryption; secret key"],
  ["Paper 1", "2 Data transmission", "2.3 Encryption", "2.3.2", "Asymmetric encryption 与 public/private keys", "Asymmetric encryption with public and private keys", "用于标记 public key、private key、加密解密配对的题目。", "asymmetric encryption; public key; private key"],
  ["Paper 1", "2 Data transmission", "2.3 Encryption", "2.3.2", "Symmetric 与 asymmetric encryption 的比较", "Compare symmetric and asymmetric encryption", "用于标记两类加密的流程、密钥管理和适用性的比较题。", "symmetric vs asymmetric; keys"],

  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.1a", "CPU 的作用", "Role of the CPU", "用于标记 CPU processes instructions and data, receives input and produces output 的题目。", "CPU; processor; instructions; data"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.1b", "Microprocessor 的含义", "Meaning of microprocessor", "用于标记 single-chip integrated circuit 类型处理器的题目。", "microprocessor; integrated circuit; chip"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.2a", "Von Neumann architecture 中 CPU 组件", "CPU components in Von Neumann architecture", "用于标记 ALU, CU, registers, buses 组成结构的题目。", "Von Neumann; CPU components"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.2a", "ALU 与 CU 的作用", "Roles of ALU and CU", "用于标记 arithmetic logic unit 和 control unit 的功能。", "ALU; CU; control unit"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.2a", "CPU registers: PC, MAR, MDR, CIR, ACC", "CPU registers: PC, MAR, MDR, CIR and ACC", "用于标记各寄存器名称、存储内容和 FDE 中作用。", "PC; MAR; MDR; CIR; ACC; registers"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.2a", "Address bus, data bus, control bus", "Address, data and control buses", "用于标记地址、数据、控制信号在 CPU/RAM 间的传输。", "address bus; data bus; control bus"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.2b", "Fetch-decode-execute cycle 过程", "Fetch-decode-execute cycle process", "用于标记取指、译码、执行完整步骤和组件协作的题目。", "FDE cycle; fetch; decode; execute"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.2b", "RAM 与 CPU 在 FDE cycle 中的数据交换", "Data and instructions moving between RAM and CPU in FDE", "用于标记从 RAM 获取 instruction/data、写入寄存器、通过 buses 传输的题目。", "RAM; FDE; registers; buses"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.3", "CPU cores 对性能的影响", "Effect of CPU cores on performance", "用于标记 core 数量与并行处理/性能关系的题目。", "CPU cores; performance"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.3", "Cache size 对 CPU 性能的影响", "Effect of cache size on CPU performance", "用于标记 cache temporarily stores data/instructions and affects performance 的题目。", "cache; CPU performance"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.3", "Clock speed 对 CPU 性能的影响", "Effect of clock speed on CPU performance", "用于标记 clock rate、每秒 cycles 和性能关系的题目。", "clock speed; CPU performance"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.4", "CPU instruction set", "CPU instruction set", "用于标记 CPU 可处理的 machine code commands 列表。", "instruction set; machine code"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.5", "Embedded system 的目的和特征", "Purpose and characteristics of embedded systems", "用于标记 dedicated function、与 general-purpose computer 比较。", "embedded system; dedicated function"],
  ["Paper 1", "3 Hardware", "3.1 Computer architecture", "3.1.5", "Embedded system 的常见设备例子", "Common embedded system examples", "用于标记家电、汽车、安全、照明、售货机等 embedded examples。", "embedded examples; appliances; cars; security; lighting"],

  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.1", "Input device 的定义和作用", "Definition and purpose of input devices", "用于标记输入设备 why required、send data to computer 的题目。", "input device; input"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.1", "Barcode scanner", "Barcode scanner", "用于标记 barcode scanner 的用途、数据输入和适用场景。", "barcode scanner; input device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.1", "Digital camera", "Digital camera", "用于标记 digital camera 作为 input device 的用途。", "digital camera; input device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.1", "Keyboard", "Keyboard", "用于标记 keyboard 输入 text/commands 的题目。", "keyboard; input device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.1", "Microphone", "Microphone", "用于标记 microphone 输入 sound 的题目。", "microphone; input device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.1", "Optical mouse", "Optical mouse", "用于标记 optical mouse 输入 pointer movement 的题目。", "optical mouse; input device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.1", "QR code scanner", "QR code scanner", "用于标记 QR code scanner 的用途和场景。", "QR code scanner; input device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.1", "Touch screen 类型：resistive, capacitive, infra-red", "Touch screens: resistive, capacitive and infra-red", "用于标记触摸屏类型、输入/输出结合设备和适用场景。", "touch screen; resistive; capacitive; infra-red"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.1", "2D scanner 和 3D scanner", "2D and 3D scanners", "用于标记二维/三维扫描仪输入数据和适用场景。", "2D scanner; 3D scanner; input device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.2", "Output device 的定义和作用", "Definition and purpose of output devices", "用于标记输出设备 why required、show results from computer 的题目。", "output device; output"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.2", "Actuator", "Actuator", "用于标记 actuator 作为输出设备、把信号转为动作的题目。", "actuator; output device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.2", "DLP projector", "DLP projector", "用于标记 digital light processing projector 的输出场景。", "DLP projector; output device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.2", "Inkjet printer", "Inkjet printer", "用于标记 inkjet printer 的用途、适用性和比较题。", "inkjet printer; output device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.2", "Laser printer", "Laser printer", "用于标记 laser printer 的用途、适用性和比较题。", "laser printer; output device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.2", "LED screen", "LED screen", "用于标记 LED screen 的输出场景。", "LED screen; output device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.2", "LCD projector", "LCD projector", "用于标记 LCD projector 的输出场景。", "LCD projector; output device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.2", "LCD screen", "LCD screen", "用于标记 LCD screen 的输出场景。", "LCD screen; output device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.2", "Speaker", "Speaker", "用于标记 speaker 输出 sound 的题目。", "speaker; output device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.2", "3D printer", "3D printer", "用于标记 3D printer 输出实体物体的题目。", "3D printer; output device"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3a", "Sensor 的定义和作用", "Definition and purpose of sensors", "用于标记传感器采集环境数据、供系统处理的题目。", "sensor; input; data capture"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Acoustic sensor", "Acoustic sensor", "用于标记声音/噪声数据采集场景。", "acoustic sensor; sound"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Accelerometer sensor", "Accelerometer sensor", "用于标记加速度、运动、倾斜等数据采集场景。", "accelerometer; acceleration; motion"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Flow sensor", "Flow sensor", "用于标记液体/气体流量数据采集场景。", "flow sensor; flow rate"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Gas sensor", "Gas sensor", "用于标记气体浓度或泄漏检测场景。", "gas sensor; gas level"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Humidity sensor", "Humidity sensor", "用于标记空气湿度数据采集场景。", "humidity sensor; humidity"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Infra-red sensor", "Infra-red sensor", "用于标记红外、热量、接近/遥控等场景。", "infra-red sensor; IR"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Level sensor", "Level sensor", "用于标记液位/料位检测场景。", "level sensor; liquid level"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Light sensor", "Light sensor", "用于标记光强、自动照明等场景。", "light sensor; brightness"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Magnetic field sensor", "Magnetic field sensor", "用于标记磁场检测场景。", "magnetic field sensor"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Moisture sensor", "Moisture sensor", "用于标记土壤含水量等 moisture 检测场景。", "moisture sensor; soil moisture"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "pH sensor", "pH sensor", "用于标记酸碱度检测场景。", "pH sensor; acidity; alkalinity"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Pressure sensor", "Pressure sensor", "用于标记压力检测场景。", "pressure sensor; pressure"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Proximity sensor", "Proximity sensor", "用于标记接近/距离检测场景。", "proximity sensor; distance"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "Temperature sensor", "Temperature sensor", "用于标记温度检测场景。", "temperature sensor; temperature"],
  ["Paper 1", "3 Hardware", "3.2 Input and output devices", "3.2.3b", "根据场景选择合适的 sensor", "Choose a suitable sensor for a scenario", "用于标记题目要求从传感器列表中选择最合适传感器并解释。", "sensor selection; scenario"],

  ["Paper 1", "3 Hardware", "3.3 Data storage", "3.3.1", "Primary storage 的含义", "Meaning of primary storage", "用于标记 CPU 可直接访问的存储。", "primary storage; CPU access"],
  ["Paper 1", "3 Hardware", "3.3 Data storage", "3.3.1", "RAM 的作用", "Role of RAM", "用于标记 volatile, temporary data/instructions, currently running programs 的题目。", "RAM; volatile; primary storage"],
  ["Paper 1", "3 Hardware", "3.3 Data storage", "3.3.1", "ROM 的作用", "Role of ROM", "用于标记 non-volatile, boot instructions/firmware 的题目。", "ROM; non-volatile; primary storage"],
  ["Paper 1", "3 Hardware", "3.3 Data storage", "3.3.1", "RAM 与 ROM 的区别和必要性", "Differences between RAM and ROM and why both are needed", "用于标记 RAM/ROM 比较、计算机为何需要两者。", "RAM vs ROM"],
  ["Paper 1", "3 Hardware", "3.3 Data storage", "3.3.2", "Secondary storage 的含义和必要性", "Meaning and need for secondary storage", "用于标记非 CPU 直接访问、更永久保存数据的题目。", "secondary storage; permanent storage"],
  ["Paper 1", "3 Hardware", "3.3 Data storage", "3.3.3", "Magnetic storage 的工作方式和例子", "Operation and examples of magnetic storage", "用于标记 platters/tracks/sectors/electromagnets/HDD。", "magnetic storage; HDD; platter; track; sector"],
  ["Paper 1", "3 Hardware", "3.3 Data storage", "3.3.3", "Optical storage 的工作方式和例子", "Operation and examples of optical storage", "用于标记 lasers, pits and lands, CD/DVD/Blu-ray。", "optical storage; laser; pits; lands; CD; DVD; Blu-ray"],
  ["Paper 1", "3 Hardware", "3.3 Data storage", "3.3.3", "Solid-state flash memory 的工作方式和例子", "Operation and examples of solid-state flash memory", "用于标记 NAND/NOR、control/floating gates、SSD/SD card/USB drive。", "solid-state; flash memory; SSD; SD card; USB drive"],
  ["Paper 1", "3 Hardware", "3.3 Data storage", "3.3.4", "Virtual memory 的创建、使用和必要性", "Virtual memory creation, use and need", "用于标记 RAM 与虚拟内存之间 page transfer、RAM 不足时使用的题目。", "virtual memory; pages; RAM"],
  ["Paper 1", "3 Hardware", "3.3 Data storage", "3.3.5", "Cloud storage 的含义", "Meaning of cloud storage", "用于标记远程访问、服务器和存储基础设施的题目。", "cloud storage; remote access; servers"],
  ["Paper 1", "3 Hardware", "3.3 Data storage", "3.3.6", "Cloud storage 与 local storage 的优缺点比较", "Advantages and disadvantages of cloud storage compared with local storage", "用于标记 cloud vs local 的评价、场景适用性。", "cloud vs local; advantages; disadvantages"],

  ["Paper 1", "3 Hardware", "3.4 Network hardware", "3.4.1", "NIC 访问网络的作用", "Network interface card for network access", "用于标记计算机需要 NIC 才能访问网络的题目。", "NIC; network interface card"],
  ["Paper 1", "3 Hardware", "3.4 Network hardware", "3.4.2", "MAC address 的含义和目的", "Meaning and purpose of MAC addresses", "用于标记制造时分配、唯一硬件地址等题目。", "MAC address; hardware address"],
  ["Paper 1", "3 Hardware", "3.4 Network hardware", "3.4.2", "MAC address 的结构", "Structure of MAC addresses", "用于标记 hexadecimal, manufacturer code, serial code 的题目。", "MAC structure; hexadecimal; manufacturer code; serial code"],
  ["Paper 1", "3 Hardware", "3.4 Network hardware", "3.4.3a", "IP address 的含义和目的", "Meaning and purpose of IP addresses", "用于标记网络分配地址、定位设备的题目。", "IP address; network address"],
  ["Paper 1", "3 Hardware", "3.4 Network hardware", "3.4.3b", "Static IP 与 dynamic IP", "Static and dynamic IP addresses", "用于标记固定 IP 与动态分配 IP 的比较和场景。", "static IP; dynamic IP"],
  ["Paper 1", "3 Hardware", "3.4 Network hardware", "3.4.3b", "IPv4 与 IPv6 的特征和区别", "Characteristics and differences of IPv4 and IPv6", "用于标记 IPv4/IPv6 位数、地址容量、格式等比较题。", "IPv4; IPv6"],
  ["Paper 1", "3 Hardware", "3.4 Network hardware", "3.4.4", "Router 在网络中的作用", "Role of routers in a network", "用于标记发送数据到特定目的地、分配 IP、连接 LAN 到 internet。", "router; routing; IP assignment; LAN; internet"],

  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.1", "System software 与 application software 的区别", "Difference between system software and application software", "用于标记系统软件提供计算机所需服务、应用软件提供用户所需服务。", "system software; application software"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.1", "System software 和 application software 的例子", "Examples of system and application software", "用于标记 OS、utility software、word processor 等例子分类。", "software examples; operating system; utility; application"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.2", "Operating system 管理文件", "Operating system file management", "用于标记 OS manages files/folders/storage 的题目。", "operating system; file management"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.2", "Operating system 处理中断", "Operating system interrupt handling", "用于标记 OS handles interrupts 的功能概述。", "operating system; interrupts"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.2", "Operating system 提供 user interface", "Operating system user interface", "用于标记 CLI/GUI 或提供 interface 的题目。", "operating system; user interface"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.2", "Operating system 管理 peripherals 和 drivers", "Operating system peripheral and driver management", "用于标记设备驱动、外设管理。", "operating system; peripherals; drivers"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.2", "Operating system 管理 memory", "Operating system memory management", "用于标记分配 RAM、管理内存资源。", "operating system; memory management"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.2", "Operating system 管理 multitasking", "Operating system multitasking management", "用于标记同时运行多个程序、调度任务。", "operating system; multitasking"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.2", "Operating system 作为 applications 平台", "Operating system as a platform for applications", "用于标记 applications run on OS 的题目。", "operating system; application platform"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.2", "Operating system 提供系统安全和账户管理", "Operating system security and user account management", "用于标记 user accounts, permissions, system security。", "operating system; security; user accounts"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.3", "Hardware, firmware, OS 与 application 的启动/运行层级", "Hardware, firmware, operating system and application stack", "用于标记 bootloader runs on hardware, OS runs on firmware, applications run on OS。", "hardware; firmware; bootloader; operating system; applications"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.4", "Interrupt 的产生", "How interrupts are generated", "用于标记硬件/软件事件触发 interrupt 的题目。", "interrupt generation"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.4", "Interrupt service routine 处理中断", "Interrupt service routine handling", "用于标记 ISR 的作用和中断处理流程。", "interrupt service routine; ISR"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.4", "Interrupt 处理后的结果", "What happens as a result of interrupts", "用于标记保存状态、执行 ISR、恢复任务等过程题。", "interrupt result; context"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.4", "Software interrupt 的例子", "Software interrupt examples", "用于标记 division by zero、two processes accessing same memory location。", "software interrupt; division by zero; memory conflict"],
  ["Paper 1", "4 Software", "4.1 Types of software and interrupts", "4.1.4", "Hardware interrupt 的例子", "Hardware interrupt examples", "用于标记 keyboard press、mouse movement 等硬件中断。", "hardware interrupt; keyboard; mouse"],

  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.1", "High-level language 的含义", "Meaning of high-level languages", "用于标记接近人类语言、易读写、机器独立等题目。", "high-level language"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.1", "Low-level language 的含义", "Meaning of low-level languages", "用于标记接近机器码、硬件控制、难读写等题目。", "low-level language"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.1", "High-level 与 low-level language 的优缺点比较", "Advantages and disadvantages of high-level and low-level languages", "用于标记 readability, debugging, machine independence, hardware manipulation。", "language comparison; readability; debugging; machine independence; hardware"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.2", "Assembly language 与 mnemonics", "Assembly language and mnemonics", "用于标记 assembly 是低级语言、使用 mnemonics。", "assembly language; mnemonics"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.2", "Assembler 将 assembly 翻译为 machine code", "Assembler translates assembly language to machine code", "用于标记 assembler 的作用。", "assembler; machine code"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.3", "Compiler 的工作方式", "Compiler operation", "用于标记 compiler translates whole code before execution and produces executable file。", "compiler; executable file; whole code"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.3", "Interpreter 的工作方式", "Interpreter operation", "用于标记 interpreter translates and executes line by line。", "interpreter; line by line"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.3", "Compiler 的错误报告方式", "Compiler error reporting", "用于标记 whole-code error report。", "compiler; error report"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.3", "Interpreter 的错误处理方式", "Interpreter error handling", "用于标记发现错误时停止执行。", "interpreter; error handling"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.4", "Compiler 与 interpreter 的优缺点比较", "Advantages and disadvantages of compilers and interpreters", "用于标记开发阶段常用 interpreter、最终程序常用 compiler 等比较题。", "compiler vs interpreter; advantages; disadvantages"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.5", "IDE 在编写程序中的作用", "Role of IDEs in writing program code", "用于标记 IDE supports writing, running, debugging and translating code。", "IDE; programming environment"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.5", "IDE code editor 和 run-time environment", "IDE code editor and run-time environment", "用于标记编辑代码和运行代码环境功能。", "IDE; code editor; run-time environment"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.5", "IDE translators 和 error diagnostics", "IDE translators and error diagnostics", "用于标记 IDE 内置翻译器和错误诊断功能。", "IDE; translator; error diagnostics"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.5", "IDE auto-completion 和 auto-correction", "IDE auto-completion and auto-correction", "用于标记自动补全、自动纠错功能。", "IDE; auto-completion; auto-correction"],
  ["Paper 1", "4 Software", "4.2 Programming languages, translators and IDEs", "4.2.5", "IDE prettyprint", "IDE prettyprint", "用于标记自动格式化/美化代码功能。", "IDE; prettyprint; formatting"],

  ["Paper 1", "5 The internet and its uses", "5.1 The internet and the world wide web", "5.1.1", "Internet 与 World Wide Web 的区别", "Difference between the internet and the world wide web", "用于标记 internet is infrastructure, WWW is websites/web pages accessed through internet。", "internet; world wide web; WWW"],
  ["Paper 1", "5 The internet and its uses", "5.1 The internet and the world wide web", "5.1.2", "URL 的含义和组成", "Meaning and components of URLs", "用于标记 protocol, domain name, web page/file name。", "URL; protocol; domain name; file name"],
  ["Paper 1", "5 The internet and its uses", "5.1 The internet and the world wide web", "5.1.3", "HTTP 的目的和运作", "Purpose and operation of HTTP", "用于标记 hypertext transfer protocol 的作用。", "HTTP"],
  ["Paper 1", "5 The internet and its uses", "5.1 The internet and the world wide web", "5.1.3", "HTTPS 的目的和运作", "Purpose and operation of HTTPS", "用于标记 secure HTTP、安全传输网页数据。", "HTTPS; secure protocol"],
  ["Paper 1", "5 The internet and its uses", "5.1 The internet and the world wide web", "5.1.4", "Web browser 渲染 HTML 并显示网页", "Web browser renders HTML and displays web pages", "用于标记 browser 的主要目的。", "web browser; HTML; render"],
  ["Paper 1", "5 The internet and its uses", "5.1 The internet and the world wide web", "5.1.4", "Web browser 常见功能", "Common web browser functions", "用于标记 bookmarks, history, multiple tabs, cookies, navigation tools, address bar。", "browser functions; bookmarks; history; tabs; cookies; address bar"],
  ["Paper 1", "5 The internet and its uses", "5.1 The internet and the world wide web", "5.1.5", "输入 URL 后定位网页：DNS 和 IP address", "Locating a web page after entering a URL: DNS and IP address", "用于标记 DNS resolves domain name to IP address 的题目。", "DNS; IP address; URL"],
  ["Paper 1", "5 The internet and its uses", "5.1 The internet and the world wide web", "5.1.5", "输入 URL 后 retrieving 和 displaying webpage", "Retrieving and displaying a web page", "用于标记 browser requests web server, HTML returned and rendered。", "web server; browser; HTML; retrieve; display"],
  ["Paper 1", "5 The internet and its uses", "5.1 The internet and the world wide web", "5.1.6", "Cookies 的含义", "Meaning of cookies", "用于标记网站在浏览器中存储的小数据项。", "cookies"],
  ["Paper 1", "5 The internet and its uses", "5.1 The internet and the world wide web", "5.1.6", "Session cookies 与 persistent cookies", "Session and persistent cookies", "用于标记临时 cookie 与持久 cookie 的区别。", "session cookie; persistent cookie"],
  ["Paper 1", "5 The internet and its uses", "5.1 The internet and the world wide web", "5.1.6", "Cookies 的用途", "Uses of cookies", "用于标记保存个人信息、偏好、购物车、登录信息。", "cookies; preferences; shopping cart; login details"],

  ["Paper 1", "5 The internet and its uses", "5.2 Digital currency", "5.2.1", "Digital currency 的概念", "Concept of digital currency", "用于标记 only exists electronically 的数字货币。", "digital currency; electronic"],
  ["Paper 1", "5 The internet and its uses", "5.2 Digital currency", "5.2.1", "Digital currencies 的使用", "Uses of digital currencies", "用于标记数字货币支付、转账等使用场景。", "digital currency; payment; transaction"],
  ["Paper 1", "5 The internet and its uses", "5.2 Digital currency", "5.2.2", "Blockchain 的基本概念", "Basic concept of blockchain", "用于标记 digital ledger, time-stamped records, cannot be altered。", "blockchain; ledger; time-stamped records"],
  ["Paper 1", "5 The internet and its uses", "5.2 Digital currency", "5.2.2", "Blockchain 如何追踪 digital currency transactions", "How blockchain tracks digital currency transactions", "用于标记用区块链记录和追踪交易的过程题。", "blockchain; transaction tracking"],

  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Brute-force attack", "Brute-force attack", "用于标记反复尝试密码/密钥以获得访问权限的攻击。", "brute-force attack; password"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Data interception", "Data interception", "用于标记传输过程中截获数据的威胁。", "data interception; transmission"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "DDoS attack", "Distributed denial of service attack", "用于标记大量请求使服务不可用的攻击。", "DDoS; denial of service"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Hacking", "Hacking", "用于标记未经授权访问系统或数据。", "hacking; unauthorised access"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Malware 总览", "Malware overview", "用于标记 malicious software 的总体概念和目的。", "malware; malicious software"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Virus", "Virus", "用于标记依附文件/程序、复制传播的恶意软件。", "virus; malware"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Worm", "Worm", "用于标记可自我复制并通过网络传播的恶意软件。", "worm; malware"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Trojan horse", "Trojan horse", "用于标记伪装成合法软件的恶意程序。", "Trojan horse; malware"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Spyware", "Spyware", "用于标记秘密收集用户数据的恶意软件。", "spyware; malware"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Adware", "Adware", "用于标记显示广告/跟踪广告行为的软件威胁。", "adware; malware"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Ransomware", "Ransomware", "用于标记加密/锁定数据并勒索赎金的恶意软件。", "ransomware; malware"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Pharming", "Pharming", "用于标记把用户重定向到伪造网站的攻击。", "pharming; fake website"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Phishing", "Phishing", "用于标记伪装通信诱骗用户提供敏感信息。", "phishing; fake email; sensitive information"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.1", "Social engineering", "Social engineering", "用于标记通过操纵人来获取信息或访问权限。", "social engineering; manipulation"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "Access levels", "Access levels", "用于标记通过权限级别限制用户访问数据。", "access levels; permissions"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "Anti-malware, anti-virus 和 anti-spyware", "Anti-malware, anti-virus and anti-spyware", "用于标记检测、隔离、删除 malware 的安全措施。", "anti-malware; anti-virus; anti-spyware"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "Username and password authentication", "Username and password authentication", "用于标记用户名密码验证身份。", "username; password; authentication"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "Biometric authentication", "Biometric authentication", "用于标记指纹、面部、虹膜等生物识别验证。", "biometrics; authentication"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "Two-step verification", "Two-step verification", "用于标记两步验证/二因素验证提升安全。", "two-step verification; 2FA"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "Automating software updates", "Automating software updates", "用于标记自动更新修补漏洞。", "software updates; patches"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "Checking spelling and tone of communications", "Checking spelling and tone of communications", "用于标记通过语言异常识别 phishing/social engineering。", "spelling; tone; communication"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "Checking URLs attached to links", "Checking URLs attached to links", "用于标记检查链接地址避免 phishing/pharming。", "URL check; links"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "Firewalls", "Firewalls", "用于标记监控/过滤进出网络流量的安全措施。", "firewall; network traffic"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "Privacy settings", "Privacy settings", "用于标记限制个人信息可见性和访问范围。", "privacy settings"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "Proxy-servers", "Proxy-servers", "用于标记代理服务器隐藏/过滤/控制访问。", "proxy server"],
  ["Paper 1", "5 The internet and its uses", "5.3 Cyber security", "5.3.2", "SSL security protocol", "Secure socket layer security protocol", "用于标记 SSL 提供安全连接和加密传输。", "SSL; secure socket layer"],

  ["Paper 1", "6 Automated and emerging technologies", "6.1 Automated systems", "6.1.1", "Sensors, microprocessors 与 actuators 的协作", "Sensors, microprocessors and actuators working together", "用于标记自动控制系统的 input-process-output-control loop。", "automated system; sensor; microprocessor; actuator"],
  ["Paper 1", "6 Automated and emerging technologies", "6.1 Automated systems", "6.1.1", "Automated systems 的应用场景", "Automated system scenarios", "用于标记 industry, transport, agriculture, weather, gaming, lighting, science 等场景。", "industry; transport; agriculture; weather; gaming; lighting; science"],
  ["Paper 1", "6 Automated and emerging technologies", "6.1 Automated systems", "6.1.2", "Automated system 的优点", "Advantages of automated systems", "用于标记给定场景中自动化系统的 benefits。", "automated system; advantages"],
  ["Paper 1", "6 Automated and emerging technologies", "6.1 Automated systems", "6.1.2", "Automated system 的缺点", "Disadvantages of automated systems", "用于标记给定场景中自动化系统的 drawbacks。", "automated system; disadvantages"],
  ["Paper 1", "6 Automated and emerging technologies", "6.2 Robotics", "6.2.1", "Robotics 的含义", "Meaning of robotics", "用于标记设计、构建和操作 robots 的 computer science 分支。", "robotics"],
  ["Paper 1", "6 Automated and emerging technologies", "6.2 Robotics", "6.2.2", "Robot 的机械结构特征", "Mechanical structure of robots", "用于标记 robot has mechanical structure/framework。", "robot; mechanical structure"],
  ["Paper 1", "6 Automated and emerging technologies", "6.2 Robotics", "6.2.2", "Robot 的电子组件", "Electrical components of robots", "用于标记 sensors, microprocessors, actuators in robots。", "robot; sensors; microprocessors; actuators"],
  ["Paper 1", "6 Automated and emerging technologies", "6.2 Robotics", "6.2.2", "Robot 可编程特征", "Programmable nature of robots", "用于标记 robots are programmable。", "robot; programmable"],
  ["Paper 1", "6 Automated and emerging technologies", "6.2 Robotics", "6.2.3", "Robots 的应用角色和例子", "Roles and examples of robots", "用于标记 factory equipment, domestic robots, drones, industry, medicine 等。", "robots; factory; domestic; drones; medicine"],
  ["Paper 1", "6 Automated and emerging technologies", "6.2 Robotics", "6.2.3", "Robots 使用的优点和缺点", "Advantages and disadvantages of using robots", "用于标记给定场景中 robots 的 benefits/drawbacks。", "robots; advantages; disadvantages"],
  ["Paper 1", "6 Automated and emerging technologies", "6.3 Artificial intelligence", "6.3.1", "AI 的含义", "Meaning of artificial intelligence", "用于标记 computers simulate intelligent behaviour。", "AI; artificial intelligence"],
  ["Paper 1", "6 Automated and emerging technologies", "6.3 Artificial intelligence", "6.3.2", "AI 的主要特征", "Main characteristics of AI", "用于标记 collect data, rules for using data, reasoning, learning/adapting。", "AI characteristics; data; rules; reasoning; learning; adapting"],
  ["Paper 1", "6 Automated and emerging technologies", "6.3 Artificial intelligence", "6.3.3", "AI systems 的基本 operation", "Basic operation of AI systems", "用于标记 AI 系统如何模拟智能行为的流程性题目。", "AI system; operation"],
  ["Paper 1", "6 Automated and emerging technologies", "6.3 Artificial intelligence", "6.3.3", "Expert systems 的组成", "Components of expert systems", "用于标记 knowledge base, rule base, inference engine, interface。", "expert system; knowledge base; rule base; inference engine; interface"],
  ["Paper 1", "6 Automated and emerging technologies", "6.3 Artificial intelligence", "6.3.3", "Machine learning 的含义", "Meaning of machine learning", "用于标记 program can automatically adapt its own processes and/or data。", "machine learning; adapt"],

  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.1", "Program development life cycle 总览", "Program development life cycle overview", "用于标记 analysis, design, coding, testing 四阶段识别。", "program development life cycle; PDLC"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.1", "Analysis 阶段：abstraction, decomposition, requirements", "Analysis stage: abstraction, decomposition and requirements", "用于标记分析阶段识别问题、抽象、分解、确定需求。", "analysis; abstraction; decomposition; requirements"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.1", "Design 阶段：structure diagrams, flowcharts, pseudocode", "Design stage: structure diagrams, flowcharts and pseudocode", "用于标记设计阶段用不同表示方法构造 solution。", "design; structure diagram; flowchart; pseudocode"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.1", "Coding 阶段：writing code 和 iterative testing", "Coding stage: writing code and iterative testing", "用于标记编码阶段写程序并迭代测试。", "coding; iterative testing"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.1", "Testing 阶段：test data 测试程序", "Testing stage using test data", "用于标记测试阶段使用测试数据检查程序。", "testing; test data"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.2a", "Computer system 与 sub-systems", "Computer systems and sub-systems", "用于标记系统由子系统组成、子系统继续分解。", "system; sub-system"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.2b", "Problem decomposition", "Problem decomposition", "用于标记把问题分解为 component parts 的题目。", "decomposition; component parts"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.2c", "Inputs, processes, outputs and storage", "Inputs, processes, outputs and storage", "用于标记分析/设计 solution 时识别 IPO 和 storage。", "inputs; processes; outputs; storage"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.2c", "Structure diagrams 设计 solution", "Using structure diagrams to design solutions", "用于标记结构图设计或补全。", "structure diagram"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.2c", "Flowcharts 设计 solution", "Using flowcharts to design solutions", "用于标记流程图设计、解释或补全。", "flowchart"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.2c", "Pseudocode 设计 solution", "Using pseudocode to design solutions", "用于标记伪代码设计、解释或补全。", "pseudocode"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.3", "说明 algorithm 的 purpose", "State the purpose of an algorithm", "用于标记识别给定算法做什么。", "algorithm purpose"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.3", "描述 algorithm 的 processes", "Describe processes in an algorithm", "用于标记逐步解释给定算法流程。", "algorithm process; explanation"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.4", "Linear search", "Linear search", "用于标记线性搜索算法、追踪、编写或改错。", "linear search"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.4", "Bubble sort", "Bubble sort", "用于标记冒泡排序算法、追踪、编写或改错。", "bubble sort"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.4", "Totalling", "Totalling", "用于标记累加总和的 standard method。", "totalling; total"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.4", "Counting", "Counting", "用于标记计数器、统计满足条件数量的 standard method。", "counting; counter"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.4", "Finding maximum, minimum and average", "Finding maximum, minimum and average values", "用于标记找最大值、最小值、平均值算法。", "maximum; minimum; average"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.5a", "Validation checks 的需要", "Need for validation checks", "用于标记检查 input data 是否合理/可接受。", "validation; input data"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.5a", "Range check", "Range check", "用于标记范围检查。", "range check; validation"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.5a", "Length check", "Length check", "用于标记长度检查。", "length check; validation"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.5a", "Type check", "Type check", "用于标记数据类型检查。", "type check; validation"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.5a", "Presence check", "Presence check", "用于标记必填/是否为空检查。", "presence check; validation"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.5a", "Format check", "Format check", "用于标记格式检查。", "format check; validation"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.5a", "Check digit validation", "Check digit validation", "用于标记用 check digit 做 validation 的题目。", "check digit; validation"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.5b", "Verification checks 的需要", "Need for verification checks", "用于标记检查输入数据是否被准确录入。", "verification; input data"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.5b", "Visual check", "Visual check", "用于标记人工查看确认输入。", "visual check; verification"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.5b", "Double entry check", "Double entry check", "用于标记双重输入比对。", "double entry check; verification"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.6", "Normal test data", "Normal test data", "用于标记有效且典型的数据。", "normal test data"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.6", "Abnormal test data", "Abnormal test data", "用于标记无效/应被拒绝的数据。", "abnormal test data"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.6", "Extreme test data", "Extreme test data", "用于标记 largest/smallest acceptable values。", "extreme test data"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.6", "Boundary test data", "Boundary test data", "用于标记 acceptable boundary values and corresponding rejected values。", "boundary test data"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.7", "Trace table 和 dry-run", "Trace tables and dry runs", "用于标记完成 trace table、记录 variables, outputs, prompts。", "trace table; dry run; variables; outputs; prompts"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.8", "识别 algorithm errors", "Identify errors in algorithms", "用于标记找出给定算法中的逻辑/边界/变量错误。", "algorithm errors; debugging"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.8", "修正 algorithm errors", "Correct errors in algorithms", "用于标记建议或写出修正方法。", "algorithm correction; debugging"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.9", "Writing algorithms for given problems", "Write algorithms for given problems", "用于标记从题目场景写完整算法。", "write algorithm; scenario"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.9", "Amending algorithms", "Amend algorithms for given problems", "用于标记在已有算法基础上修改/补全。", "amend algorithm"],
  ["Paper 2", "7 Algorithm design and problem-solving", "7 Algorithm design and problem-solving", "7.9", "Algorithm 表达的精确性", "Precision when writing algorithms", "用于标记使用 x > y 等精确条件表达，而不是模糊自然语言。", "precision; algorithm notation"],

  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.1", "声明和使用 variables", "Declare and use variables", "用于标记变量声明、赋值、更新。", "variables; declaration; assignment"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.1", "声明和使用 constants", "Declare and use constants", "用于标记常量声明和使用。", "constants"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.2", "Integer data type", "Integer data type", "用于标记整数类型。", "integer; data type"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.2", "Real data type", "Real data type", "用于标记实数/小数类型。", "real; data type"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.2", "Char data type", "Char data type", "用于标记单个字符类型。", "char; data type"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.2", "String data type", "String data type", "用于标记字符串类型。", "string; data type"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.2", "Boolean data type", "Boolean data type", "用于标记 TRUE/FALSE 逻辑类型。", "Boolean; data type"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.3", "Input statements", "Input statements", "用于标记用户输入、读取数据。", "input; programming"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.3", "Output statements", "Output statements", "用于标记显示/打印输出。", "output; programming"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4a", "Sequence", "Sequence", "用于标记语句按顺序执行。", "sequence"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4b", "IF selection", "IF selection", "用于标记 IF/THEN/ELSE 条件选择。", "IF; selection"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4b", "CASE selection", "CASE selection", "用于标记 CASE/SELECT 分支选择。", "CASE; selection"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4c", "Count-controlled loops", "Count-controlled loops", "用于标记 FOR/NEXT 等固定次数循环。", "count-controlled loop; FOR"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4c", "Pre-condition loops", "Pre-condition loops", "用于标记 WHILE 等先测试条件循环。", "pre-condition loop; WHILE"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4c", "Post-condition loops", "Post-condition loops", "用于标记 REPEAT UNTIL 等后测试条件循环。", "post-condition loop; REPEAT UNTIL"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4d", "Programming 中的 totalling", "Totalling in programming", "用于标记 total accumulator 的程序实现。", "totalling; accumulator"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4d", "Programming 中的 counting", "Counting in programming", "用于标记 counter variable 的程序实现。", "counting; counter"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4e", "String length", "String length", "用于标记求字符串长度。", "string; length"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4e", "Substring", "Substring", "用于标记取子串。", "substring; string"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4e", "Upper 和 lower string conversion", "Upper and lower string conversion", "用于标记大小写转换。", "upper; lower; string"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4e", "String indexing", "String indexing", "用于标记 first character may be position zero or one。", "string index; position"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4f", "Arithmetic operators", "Arithmetic operators", "用于标记 +, -, /, *, ^, MOD, DIV 的使用。", "arithmetic operators; MOD; DIV"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4f", "Relational operators", "Relational operators", "用于标记 =, <, <=, >, >=, <> 的使用。", "relational operators; comparison"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.4f", "Logical operators", "Logical operators", "用于标记 AND, OR, NOT 的使用。", "logical operators; AND; OR; NOT"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.5", "Nested selection", "Nested selection", "用于标记嵌套 IF/CASE，最多三层。", "nested selection"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.5", "Nested iteration", "Nested iteration", "用于标记嵌套循环，最多三层。", "nested iteration; nested loops"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.6a", "Procedures 的含义", "Meaning of procedures", "用于标记 procedure 是不返回值的子程序等概念。", "procedure; subroutine"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.6a", "Functions 的含义", "Meaning of functions", "用于标记 function 返回值等概念。", "function; return value"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.6a", "Parameters 的含义", "Meaning of parameters", "用于标记参数传递，最多三参数。", "parameters"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.6b", "定义和调用 procedures", "Define and call procedures", "用于标记有/无参数 procedure 的定义和调用。", "procedure; call; parameters"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.6b", "定义和调用 functions", "Define and call functions", "用于标记有/无参数 function 的定义、调用和返回值。", "function; call; return; parameters"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.6c", "Local variables", "Local variables", "用于标记局部变量作用域。", "local variable; scope"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.6c", "Global variables", "Global variables", "用于标记全局变量作用域。", "global variable; scope"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.7", "Library routine: MOD", "Library routine: MOD", "用于标记 MOD 函数/运算例程。", "MOD; library routine"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.7", "Library routine: DIV", "Library routine: DIV", "用于标记 DIV 函数/运算例程。", "DIV; library routine"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.7", "Library routine: ROUND", "Library routine: ROUND", "用于标记 ROUND 例程。", "ROUND; library routine"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.7", "Library routine: RANDOM", "Library routine: RANDOM", "用于标记 RANDOM 例程。", "RANDOM; library routine"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.8", "Meaningful identifiers", "Meaningful identifiers", "用于标记变量、常量、数组、过程和函数使用有意义名称。", "meaningful identifiers; maintainability"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.8", "Comments for maintainability", "Comments for maintainability", "用于标记适当注释和相关语法注释。", "comments; maintainability"],
  ["Paper 2", "8 Programming", "8.1 Programming concepts", "8.1.8", "Procedures/functions for maintainability", "Procedures and functions for maintainability", "用于标记通过模块化提高可维护性。", "modularity; procedures; functions; maintainability"],

  ["Paper 2", "8 Programming", "8.2 Arrays", "8.2.1", "声明和使用 1D arrays", "Declare and use one-dimensional arrays", "用于标记一维数组声明、索引和访问。", "1D array; array declaration"],
  ["Paper 2", "8 Programming", "8.2 Arrays", "8.2.1", "声明和使用 2D arrays", "Declare and use two-dimensional arrays", "用于标记二维数组声明、行列索引和访问。", "2D array; array declaration"],
  ["Paper 2", "8 Programming", "8.2 Arrays", "8.2.2", "Arrays 的用途", "Purpose of arrays", "用于标记为什么用数组存储同类多项数据。", "array purpose"],
  ["Paper 2", "8 Programming", "8.2 Arrays", "8.2.1", "Array indexing 和变量索引", "Array indexing and variables as indexes", "用于标记第一个 index 可为 0 或 1、使用变量作下标。", "array index; variable index"],
  ["Paper 2", "8 Programming", "8.2 Arrays", "8.2.3", "用 iteration 写入 array values", "Write values into arrays using iteration", "用于标记循环赋值数组。", "array; iteration; write"],
  ["Paper 2", "8 Programming", "8.2 Arrays", "8.2.3", "用 iteration 读取 array values", "Read values from arrays using iteration", "用于标记循环读取数组。", "array; iteration; read"],
  ["Paper 2", "8 Programming", "8.2 Arrays", "8.2.3", "用 nested iteration 处理 2D arrays", "Use nested iteration with two-dimensional arrays", "用于标记嵌套循环遍历二维数组。", "2D array; nested iteration"],

  ["Paper 2", "8 Programming", "8.3 File handling", "8.3.1", "程序中使用 file storage 的目的", "Purpose of storing data in files for programs", "用于标记数据持久化、程序后续读取。", "file storage; persistence"],
  ["Paper 2", "8 Programming", "8.3 File handling", "8.3.2", "Open 和 close files", "Open and close files", "用于标记打开/关闭文件用于读写。", "file handling; open; close"],
  ["Paper 2", "8 Programming", "8.3 File handling", "8.3.2", "Read/write single items of data", "Read and write single items of data", "用于标记文件中单项数据读写。", "file handling; read; write; single item"],
  ["Paper 2", "8 Programming", "8.3 File handling", "8.3.2", "Read/write a line of text", "Read and write a line of text", "用于标记逐行读写文本。", "file handling; line of text"],

  ["Paper 2", "9 Databases", "9 Databases", "9.1", "根据需求定义 single-table database", "Define a single-table database from requirements", "用于标记从存储需求设计单表数据库。", "single-table database; requirements"],
  ["Paper 2", "9 Databases", "9 Databases", "9.1", "Fields 和 records", "Fields and records", "用于标记数据库字段和记录概念。", "field; record; database"],
  ["Paper 2", "9 Databases", "9 Databases", "9.1", "Database validation", "Database validation", "用于标记表字段的验证约束。", "database; validation"],
  ["Paper 2", "9 Databases", "9 Databases", "9.2", "Database basic data types", "Basic database data types", "用于标记 text/alphanumeric, character, Boolean, integer, real, date/time。", "database data types; text; alphanumeric; date/time"],
  ["Paper 2", "9 Databases", "9 Databases", "9.3", "Primary key 的目的", "Purpose of a primary key", "用于标记唯一识别记录。", "primary key; unique identifier"],
  ["Paper 2", "9 Databases", "9 Databases", "9.3", "选择 suitable primary key", "Choose a suitable primary key", "用于标记从给定表中识别合适主键。", "primary key; suitability"],
  ["Paper 2", "9 Databases", "9 Databases", "9.4", "SQL SELECT 和 FROM", "SQL SELECT and FROM", "用于标记读取/补全 SELECT FROM 查询。", "SQL; SELECT; FROM"],
  ["Paper 2", "9 Databases", "9 Databases", "9.4", "SQL WHERE", "SQL WHERE", "用于标记条件筛选查询。", "SQL; WHERE"],
  ["Paper 2", "9 Databases", "9 Databases", "9.4", "SQL ORDER BY ASCENDING/DESCENDING", "SQL ORDER BY ASCENDING and DESCENDING", "用于标记排序查询。", "SQL; ORDER BY; ASCENDING; DESCENDING"],
  ["Paper 2", "9 Databases", "9 Databases", "9.4", "SQL SUM 和 COUNT", "SQL SUM and COUNT", "用于标记聚合函数求和/计数。", "SQL; SUM; COUNT"],
  ["Paper 2", "9 Databases", "9 Databases", "9.4", "SQL AND 和 OR", "SQL AND and OR", "用于标记复合条件查询。", "SQL; AND; OR"],
  ["Paper 2", "9 Databases", "9 Databases", "9.4", "识别 SQL 查询输出", "Identify the output of an SQL query", "用于标记给出表和 SQL 语句后判断输出。", "SQL output; query result"],

  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.1", "识别和使用 logic gate symbols", "Identify and use logic gate symbols", "用于标记标准逻辑门符号识别和绘制。", "logic gate symbols"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.2", "NOT gate", "NOT gate", "用于标记单输入 NOT 门功能和输出。", "NOT gate"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.2", "AND gate", "AND gate", "用于标记 AND 门功能和输出。", "AND gate"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.2", "OR gate", "OR gate", "用于标记 OR 门功能和输出。", "OR gate"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.2", "NAND gate", "NAND gate", "用于标记 NAND 门功能和输出。", "NAND gate"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.2", "NOR gate", "NOR gate", "用于标记 NOR 门功能和输出。", "NOR gate"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.2", "XOR/EOR gate", "XOR or EOR gate", "用于标记 XOR/EOR 门功能和输出。", "XOR gate; EOR gate"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.2", "Logic gates 的 binary outputs", "Binary outputs of logic gates", "用于标记所有可能二进制输入对应输出。", "logic gate output; binary input"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.3a", "由 problem statement 创建 logic circuit", "Create a logic circuit from a problem statement", "用于标记根据文字条件画逻辑电路。", "logic circuit; problem statement"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.3a", "由 logic expression 创建 logic circuit", "Create a logic circuit from a logic expression", "用于标记根据表达式画逻辑电路。", "logic circuit; logic expression"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.3a", "由 truth table 创建 logic circuit", "Create a logic circuit from a truth table", "用于标记根据真值表画逻辑电路。", "logic circuit; truth table"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.3b", "由 problem statement 完成 truth table", "Complete a truth table from a problem statement", "用于标记根据文字条件填真值表。", "truth table; problem statement"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.3b", "由 logic expression 完成 truth table", "Complete a truth table from a logic expression", "用于标记根据表达式填真值表。", "truth table; logic expression"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.3b", "由 logic circuit 完成 truth table", "Complete a truth table from a logic circuit", "用于标记根据电路填真值表。", "truth table; logic circuit"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.3c", "由 problem statement 写 logic expression", "Write a logic expression from a problem statement", "用于标记根据文字条件写布尔表达式。", "logic expression; problem statement"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.3c", "由 logic circuit 写 logic expression", "Write a logic expression from a logic circuit", "用于标记根据电路写布尔表达式。", "logic expression; logic circuit"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.3c", "由 truth table 写 logic expression", "Write a logic expression from a truth table", "用于标记根据真值表写布尔表达式。", "logic expression; truth table"],
  ["Paper 2", "10 Boolean logic", "10 Boolean logic", "10.3", "Logic circuit 限制：最多三输入一输出、不化简", "Logic circuit limits: maximum three inputs, one output and no simplification", "用于标记电路绘制必须按 statement，不进行 simplification。", "logic circuit; three inputs; one output; no simplification"]
];

const headers = [
  "TagID",
  "Paper",
  "Topic",
  "Subtopic",
  "SyllabusRef",
  "KnowledgePointCN",
  "KnowledgePointEN",
  "TaggingScope",
  "Keywords"
];

const numberedRows = rows.map((row, index) => [`KP${String(index + 1).padStart(3, "0")}`, ...row]);

function csvEscape(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

function toCsv(matrix) {
  return matrix.map((row) => row.map(csvEscape).join(",")).join("\n") + "\n";
}

function mdEscape(value) {
  return String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");
}

function toMarkdown(matrix) {
  const headerLine = `| ${headers.map(mdEscape).join(" | ")} |`;
  const separator = `| ${headers.map(() => "---").join(" | ")} |`;
  const body = matrix.map((row) => `| ${row.map(mdEscape).join(" | ")} |`).join("\n");
  return [
    "# Cambridge IGCSE Computer Science 0478 Knowledge Point Tags (2026-2028)",
    "",
    "Source: local syllabus PDF `0478_y26-28_sy.pdf`, Subject content pages for Topics 1-10.",
    "",
    headerLine,
    separator,
    body,
    ""
  ].join("\n");
}

await fs.mkdir(outputDir, { recursive: true });

const csvText = toCsv([headers, ...numberedRows]);
const csvPath = path.join(outputDir, "0478_2026-2028_syllabus_knowledge_points.csv");
const mdPath = path.join(outputDir, "0478_2026-2028_syllabus_knowledge_points.md");
const xlsxPath = path.join(outputDir, "0478_2026-2028_syllabus_knowledge_points.xlsx");

await fs.writeFile(csvPath, csvText, "utf8");
await fs.writeFile(mdPath, toMarkdown(numberedRows), "utf8");

const workbook = await Workbook.fromCSV(csvText, { sheetName: "Knowledge Points" });
const sheet = workbook.worksheets.getItem("Knowledge Points");
const lastRow = numberedRows.length + 1;
const fullRange = `A1:I${lastRow}`;

sheet.freezePanes.freezeRows(1);
const table = sheet.tables.add(fullRange, true, "KnowledgePointTags");
table.style = "TableStyleMedium2";
table.showFilterButton = true;

sheet.getRange(fullRange).format = {
  wrapText: true,
  verticalAlignment: "Top",
  font: { color: "#111827" },
  borders: { preset: "all", style: "thin", color: "#E5E7EB" }
};
sheet.getRange("A1:I1").format = {
  fill: "#1F4E79",
  font: { bold: true, color: "#FFFFFF" },
  horizontalAlignment: "Center",
  verticalAlignment: "Middle",
  wrapText: true
};

const columnWidths = {
  A: 72,
  B: 76,
  C: 190,
  D: 210,
  E: 86,
  F: 280,
  G: 280,
  H: 420,
  I: 260
};
for (const [column, widthPx] of Object.entries(columnWidths)) {
  sheet.getRange(`${column}1:${column}${lastRow}`).format.columnWidthPx = widthPx;
}
sheet.getRange("A1:I1").format.rowHeightPx = 34;
sheet.getRange(`A2:I${lastRow}`).format.rowHeightPx = 58;

const sample = await workbook.inspect({
  kind: "table",
  range: "Knowledge Points!A1:I12",
  include: "values",
  tableMaxRows: 12,
  tableMaxCols: 9
});
console.log(sample.ndjson);

const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 50 },
  summary: "final formula error scan"
});
console.log(errors.ndjson);

const rendered = await workbook.render({
  sheetName: "Knowledge Points",
  range: "A1:I30",
  scale: 1
});
const previewPath = path.join(outputDir, "0478_2026-2028_syllabus_knowledge_points_preview.png");
await fs.writeFile(previewPath, Buffer.from(await rendered.arrayBuffer()));

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(xlsxPath);

console.log(JSON.stringify({
  rows: numberedRows.length,
  csvPath,
  mdPath,
  xlsxPath,
  previewPath
}, null, 2));
