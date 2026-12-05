// 型号标识符 → 市场名称。查不到时页面直接显示标识符。
// 新机型可在 Xcode 模拟器设备描述（/Library/Developer/CoreSimulator/Profiles/DeviceTypes/*/Contents/Resources/profile.plist 的 modelIdentifier）里查到。
window.DEVICE_NAMES = {
  // iPhone
  'iPhone8,1': 'iPhone 6s', 'iPhone8,2': 'iPhone 6s Plus', 'iPhone8,4': 'iPhone SE（第一代）',
  'iPhone9,1': 'iPhone 7', 'iPhone9,3': 'iPhone 7', 'iPhone9,2': 'iPhone 7 Plus', 'iPhone9,4': 'iPhone 7 Plus',
  'iPhone10,1': 'iPhone 8', 'iPhone10,4': 'iPhone 8', 'iPhone10,2': 'iPhone 8 Plus', 'iPhone10,5': 'iPhone 8 Plus',
  'iPhone10,3': 'iPhone X', 'iPhone10,6': 'iPhone X',
  'iPhone11,2': 'iPhone XS', 'iPhone11,4': 'iPhone XS Max', 'iPhone11,6': 'iPhone XS Max', 'iPhone11,8': 'iPhone XR',
  'iPhone12,1': 'iPhone 11', 'iPhone12,3': 'iPhone 11 Pro', 'iPhone12,5': 'iPhone 11 Pro Max', 'iPhone12,8': 'iPhone SE（第二代）',
  'iPhone13,1': 'iPhone 12 mini', 'iPhone13,2': 'iPhone 12', 'iPhone13,3': 'iPhone 12 Pro', 'iPhone13,4': 'iPhone 12 Pro Max',
  'iPhone14,4': 'iPhone 13 mini', 'iPhone14,5': 'iPhone 13', 'iPhone14,2': 'iPhone 13 Pro', 'iPhone14,3': 'iPhone 13 Pro Max',
  'iPhone14,6': 'iPhone SE（第三代）', 'iPhone14,7': 'iPhone 14', 'iPhone14,8': 'iPhone 14 Plus',
  'iPhone15,2': 'iPhone 14 Pro', 'iPhone15,3': 'iPhone 14 Pro Max', 'iPhone15,4': 'iPhone 15', 'iPhone15,5': 'iPhone 15 Plus',
  'iPhone16,1': 'iPhone 15 Pro', 'iPhone16,2': 'iPhone 15 Pro Max',
  'iPhone17,3': 'iPhone 16', 'iPhone17,4': 'iPhone 16 Plus', 'iPhone17,1': 'iPhone 16 Pro', 'iPhone17,2': 'iPhone 16 Pro Max',
  'iPhone17,5': 'iPhone 16e',
  'iPhone18,3': 'iPhone 17', 'iPhone18,4': 'iPhone Air', 'iPhone18,1': 'iPhone 17 Pro', 'iPhone18,2': 'iPhone 17 Pro Max',
  'iPhone18,5': 'iPhone 17e',
  'iPhone19,2': 'iPhone 18 Pro', 'iPhone19,3': 'iPhone 18 Pro Max', 'iPhone19,4': 'iPhone Duo',

  // iPad
  'iPad6,11': 'iPad（第五代）', 'iPad6,12': 'iPad（第五代）', 'iPad7,5': 'iPad（第六代）', 'iPad7,6': 'iPad（第六代）',
  'iPad7,11': 'iPad（第七代）', 'iPad7,12': 'iPad（第七代）', 'iPad11,6': 'iPad（第八代）', 'iPad11,7': 'iPad（第八代）',
  'iPad12,1': 'iPad（第九代）', 'iPad12,2': 'iPad（第九代）', 'iPad13,18': 'iPad（第十代）', 'iPad13,19': 'iPad（第十代）',
  'iPad15,7': 'iPad（A16）', 'iPad15,8': 'iPad（A16）',
  'iPad11,3': 'iPad Air（第三代）', 'iPad11,4': 'iPad Air（第三代）', 'iPad13,1': 'iPad Air（第四代）', 'iPad13,2': 'iPad Air（第四代）',
  'iPad13,16': 'iPad Air（第五代）', 'iPad13,17': 'iPad Air（第五代）',
  'iPad14,8': 'iPad Air 11 英寸（M2）', 'iPad14,9': 'iPad Air 11 英寸（M2）', 'iPad14,10': 'iPad Air 13 英寸（M2）', 'iPad14,11': 'iPad Air 13 英寸（M2）',
  'iPad15,3': 'iPad Air 11 英寸（M3）', 'iPad15,4': 'iPad Air 11 英寸（M3）', 'iPad15,5': 'iPad Air 13 英寸（M3）', 'iPad15,6': 'iPad Air 13 英寸（M3）',
  'iPad11,1': 'iPad mini（第五代）', 'iPad11,2': 'iPad mini（第五代）', 'iPad14,1': 'iPad mini（第六代）', 'iPad14,2': 'iPad mini（第六代）',
  'iPad16,1': 'iPad mini（A17 Pro）', 'iPad16,2': 'iPad mini（A17 Pro）',
  'iPad6,3': 'iPad Pro 9.7 英寸', 'iPad6,4': 'iPad Pro 9.7 英寸', 'iPad6,7': 'iPad Pro 12.9 英寸（第一代）', 'iPad6,8': 'iPad Pro 12.9 英寸（第一代）',
  'iPad7,1': 'iPad Pro 12.9 英寸（第二代）', 'iPad7,2': 'iPad Pro 12.9 英寸（第二代）', 'iPad7,3': 'iPad Pro 10.5 英寸', 'iPad7,4': 'iPad Pro 10.5 英寸',
  'iPad8,1': 'iPad Pro 11 英寸（第一代）', 'iPad8,2': 'iPad Pro 11 英寸（第一代）', 'iPad8,3': 'iPad Pro 11 英寸（第一代）', 'iPad8,4': 'iPad Pro 11 英寸（第一代）',
  'iPad8,5': 'iPad Pro 12.9 英寸（第三代）', 'iPad8,6': 'iPad Pro 12.9 英寸（第三代）', 'iPad8,7': 'iPad Pro 12.9 英寸（第三代）', 'iPad8,8': 'iPad Pro 12.9 英寸（第三代）',
  'iPad8,9': 'iPad Pro 11 英寸（第二代）', 'iPad8,10': 'iPad Pro 11 英寸（第二代）', 'iPad8,11': 'iPad Pro 12.9 英寸（第四代）', 'iPad8,12': 'iPad Pro 12.9 英寸（第四代）',
  'iPad13,4': 'iPad Pro 11 英寸（第三代）', 'iPad13,5': 'iPad Pro 11 英寸（第三代）', 'iPad13,6': 'iPad Pro 11 英寸（第三代）', 'iPad13,7': 'iPad Pro 11 英寸（第三代）',
  'iPad13,8': 'iPad Pro 12.9 英寸（第五代）', 'iPad13,9': 'iPad Pro 12.9 英寸（第五代）', 'iPad13,10': 'iPad Pro 12.9 英寸（第五代）', 'iPad13,11': 'iPad Pro 12.9 英寸（第五代）',
  'iPad14,3': 'iPad Pro 11 英寸（第四代）', 'iPad14,4': 'iPad Pro 11 英寸（第四代）', 'iPad14,5': 'iPad Pro 12.9 英寸（第六代）', 'iPad14,6': 'iPad Pro 12.9 英寸（第六代）',
  'iPad16,9': 'iPad Air 11 英寸（M4）', 'iPad16,11': 'iPad Air 13 英寸（M4）',
  'iPad19,2': 'iPad mini（A20 Pro）',
  'iPad17,2': 'iPad Pro 11 英寸（M5）', 'iPad17,4': 'iPad Pro 13 英寸（M5）',
  'iPad16,3': 'iPad Pro 11 英寸（M4）', 'iPad16,4': 'iPad Pro 11 英寸（M4）', 'iPad16,5': 'iPad Pro 13 英寸（M4）', 'iPad16,6': 'iPad Pro 13 英寸（M4）',

  // iPod
  'iPod9,1': 'iPod touch（第七代）'
};
