// Plain-language names and help text for the generic Data pages.

// Name of ONE row, used on "+ New ..." buttons and pop-up titles.
export const SINGULAR = {
  'brands': 'brand',
  'cars': 'car name',
  'car-models': 'new car model',
  'engines': 'engine',
  'transmissions': 'transmission',
  'brakes': 'brake',
  'exhausts': 'exhaust',
  'colors': 'color',
  'feature-categories': 'feature group',
  'features': 'feature',
  'wheel-designs': 'wheel design',
  'wheel-sizes': 'wheel size',
  'tyres': 'tyre',
  'tyre-sizes': 'tyre size',
  'wheel-packages': 'wheel package',
  'accessories': 'accessory',
  'suppliers': 'supplier',
  'service-types': 'service type',
  'testimonials': 'testimonial',
};

export const singular = (slug) => SINGULAR[slug] || 'item';

// Short explanation shown at the top of a Data list / form page.
export const PAGE_HELP = {
  'testimonials': 'What real customers said, shown on the home page of the website. If none is ticked "Show on the website", the whole section is hidden there.',
  'brands': 'Car makers, for example Toyota or BMW. Used by new cars, used cars and accessories.',
  'cars': 'A car name under a brand, for example "Camry" under Toyota. A new car model (year, price, options) and a used car both point to a car name.',
  'car-models': 'Cars you sell new. Use "Add a new car" to create one step by step.',
  'engines': 'Engines you can offer. Adding one here does not put it on a car yet: open the car in "Add a new car", step 2, and give it a price there.',
  'transmissions': 'Gearboxes, for example "8-speed automatic". Attach them to a car in "Add a new car", step 2.',
  'brakes': 'Brake options. Attach them to a car in "Add a new car", step 2.',
  'exhausts': 'Exhaust options. Attach them to a car in "Add a new car", step 2.',
  'colors': 'Paint colors (name + color code like #FFFFFF). Attach them to a car in "Add a new car", step 3. Also used for used cars and wheels.',
  'feature-categories': 'Groups of features, for example "Seats" or "Sound system". "Is configurable" ticked = the customer picks ONE feature from this group. Not ticked = standard equipment that comes with the car.',
  'features': 'Single features inside a group, for example "Leather seats" in "Seats". Attach them to a car in "Add a new car", step 4.',
  'wheel-designs': 'Rim designs. Used to build a wheel package.',
  'wheel-sizes': 'Rim sizes in inches. Used to build a wheel package.',
  'tyres': 'Tyre brands or types. Used to build a wheel package.',
  'tyre-sizes': 'Tyre sizes, for example 245/40 R19. Used to build a wheel package.',
  'wheel-packages': 'A full wheel = design + rim size + tyre + tyre size + color. Attach packages to a car in "Add a new car", step 3.',
  'accessories': 'Extra items sold on the website. Images and "fits these cars" are added on the accessory page after saving.',
  'deliveries': 'Orders the customer asked to have delivered. Set the fee, date and driver here.',
  'suppliers': 'Companies you buy cars and accessories from.',
  'purchases': 'Advanced view of a purchase. The normal screens are Buying stock → New purchase / Purchases.',
  'service-types': 'The service price list shown to customers (regular service, big service, ...).',
  'referral-codes': 'Every account has a referral code. You can change a code here (for example a nicer one for an agent).',
  'order-accessories': 'Accessories added to orders.',
};
