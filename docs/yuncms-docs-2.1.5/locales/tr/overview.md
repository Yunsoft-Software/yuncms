# YunCMS 2.1.5 sürüm kılavuzu

YunCMS 2.1.5 ile yapılandırılmış uygulama günlüklerini ve veritabanı denetim kayıtlarını ayrı ayrı yönetebilirsiniz. Items REST API, sorgu maliyeti sınırı aşıldığında HTTP 400 ve `QUERY_COST_LIMIT` döndürür.

## Kurulum ve güncelleme

YunCMS 2.1.5 için `npm install @yunsoft/yuncms@2.1.5` komutunu veya `yunsoftofficial/yuncms:2.1.5` Docker imajını kullanın. Mevcut bir kurulumu güncellemek için [yönetilen güncelleme kılavuzunu](https://github.com/Yunsoft-Software/yuncms/blob/v2.1.5/docs/upgrades.md) izleyin.

## Günlük ayarları

| Amaç | Proje ortamı | Compose ortamı |
| --- | --- | --- |
| Varsayılan düzeyde uygulama günlüğü | `LOG_LEVEL=info` | `YUNCMS_LOG_LEVEL=info` |
| Yapılandırılmış uygulama günlüklerini kapatma | `LOG_LEVEL=silent` | `YUNCMS_LOG_LEVEL=silent` |
| Yerleşik denetim kayıtlarını yazma | `AUDIT_LOG_ENABLED=true` | `YUNCMS_AUDIT_LOG_ENABLED=true` |
| Yeni denetim kayıtlarını durdurma | `AUDIT_LOG_ENABLED=false` | `YUNCMS_AUDIT_LOG_ENABLED=false` |

Proje ayarlarını uygulamak için YunCMS’i yeniden başlatın. Compose ortamını değiştirdikten sonra `docker compose up -d yuncms` çalıştırın. Denetim kayıtları duraklatıldığında yöneticiler mevcut kayıtları okuyabilir ve temizleme başlatabilir. Sistem alanları, İçerik Geçmişi ve Flow çalışma geçmişi kendi ayarlarını kullanır.

[Yapılandırma kılavuzuna](https://github.com/Yunsoft-Software/yuncms/blob/v2.1.5/docs/configuration.md#audit-logging-and-retention) ve [GitHub sürüm notlarına](https://github.com/Yunsoft-Software/yuncms/releases/tag/v2.1.5) bakabilirsiniz.
