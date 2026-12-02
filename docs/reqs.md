Keuangan Masjid

- membuat laporan keuangan dengan format detail dan format akhir (aggregated, bulanan)
- RBAC
    - admin
    - editor (upload transaksi detail, crud category)
    - user
- data transaksi based on:
    - upload rekening koran (BSI - tidak duplikat based on transaction id)
    - upload rekening koran (BRImo QRIS)
    - excel upload 
    - format upload bisa didownload
    - transaksi later can be tagged with category (dropdown in each row)

- sample BSI upload can use @docs/Mutasi_Rekening_7267320742.xls
- sample QRIS upload can use @docs/Agustus-9360000200431079057-MASJID AL HUDA DM3.xlsx
- sample cash upload can use @docs/Cash_202609.xlsx
- 3 uplad separated by tab
- can be downloaded / search by (transaction description, tag, amount, date)

menu:
- report (aggregated report)
- upload (3 tabs)
- config
    - setting: masjid name
    - user management
    - transaction tag/category (crud, string delimited with "-" for tree collapsible report)


create simple application
- clean code
- secure
- sqlite persistent
- lite
- beautiful

create agend.md:
- use git with ssh (not https)
- each code update with proper commit message
- push once cleared